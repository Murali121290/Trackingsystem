import imaplib
import email
from email.header import decode_header
import os
import re
import ssl
import base64
import logging
from datetime import datetime, timezone
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from app.config import settings
from app.models.ticket import FeedbackTicket
from app.models.user import User

logger = logging.getLogger("crm_email_ingestor")


def clean_header_str(value: str) -> str:
    if not value:
        return ""
    decoded_fragments = decode_header(value)
    result = []
    for fragment, encoding in decoded_fragments:
        if isinstance(fragment, bytes):
            result.append(fragment.decode(encoding or "utf-8", errors="replace"))
        else:
            result.append(str(fragment))
    return "".join(result).strip()


def extract_email_address(from_str: str) -> str:
    if not from_str:
        return ""
    match = re.search(r"<([^>]+)>", from_str)
    if match:
        return match.group(1).strip().lower()
    return from_str.strip().lower()


def generate_ticket_id(db: Session) -> str:
    today_str = datetime.now().strftime("%Y%m%d")
    prefix = f"TKT-{today_str}-"
    last_ticket = (
        db.query(FeedbackTicket)
        .filter(FeedbackTicket.ticket_id.like(f"{prefix}%"))
        .order_by(FeedbackTicket.id.desc())
        .first()
    )
    if last_ticket:
        try:
            seq = int(last_ticket.ticket_id.split("-")[-1]) + 1
        except Exception:
            seq = 1
    else:
        seq = 1
    return f"{prefix}{seq:04d}"


def process_single_email(
    raw_bytes: bytes,
    mailbox_key: str,
    db: Session,
) -> Dict[str, Any]:
    msg = email.message_from_bytes(raw_bytes)

    raw_message_id = msg.get("Message-ID", "")
    message_id = clean_header_str(raw_message_id)
    subject = clean_header_str(msg.get("Subject", "(No Subject)"))
    from_header = clean_header_str(msg.get("From", ""))
    sender_email = extract_email_address(from_header)
    sender_name = from_header.split("<")[0].strip().strip('"') if "<" in from_header else sender_email

    in_reply_to = clean_header_str(msg.get("In-Reply-To", ""))
    references = clean_header_str(msg.get("References", ""))

    # 1. Deduplication check via Message-ID in single table
    if message_id:
        existing_ticket = db.query(FeedbackTicket).filter(FeedbackTicket.message_id == message_id).first()
        if existing_ticket:
            return {"action": "duplicate_skipped", "ticket_id": existing_ticket.ticket_id}

    # Extract text, html, attachments
    body_text = ""
    body_html = ""
    attachments_to_save = []

    if msg.is_multipart():
        for part in msg.walk():
            content_type = part.get_content_type()
            content_disposition = str(part.get("Content-Disposition", ""))
            filename = part.get_filename()

            if "attachment" in content_disposition or filename:
                clean_filename = clean_header_str(filename or "attachment")
                payload = part.get_payload(decode=True)
                if payload:
                    b64_str = base64.b64encode(payload).decode("utf-8")
                    attachments_to_save.append({
                        "id": len(attachments_to_save) + 1,
                        "filename": clean_filename,
                        "content_type": content_type,
                        "file_data": b64_str,
                        "file_size": len(payload),
                    })
            elif content_type == "text/plain" and not body_text:
                payload = part.get_payload(decode=True)
                if payload:
                    body_text = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
            elif content_type == "text/html" and not body_html:
                payload = part.get_payload(decode=True)
                if payload:
                    body_html = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
    else:
        content_type = msg.get_content_type()
        payload = msg.get_payload(decode=True)
        if payload:
            decoded = payload.decode(msg.get_content_charset() or "utf-8", errors="replace")
            if content_type == "text/html":
                body_html = decoded
            else:
                body_text = decoded

    # Check if this is a forwarded email from Outlook: extract original employee sender
    clean_subj = subject
    if clean_subj.upper().startswith("FW:") or clean_subj.upper().startswith("FWD:"):
        clean_subj = re.sub(r"^(FW|FWD):\s*", "", clean_subj, flags=re.IGNORECASE).strip()

    if "From:" in body_text and "@s4carlisle.com" in body_text:
        fwd_match = re.search(r"From:\s*([^<\r\n]+)?<([a-zA-Z0-9._%+-]+@s4carlisle\.com)>", body_text, re.IGNORECASE)
        if fwd_match:
            if fwd_match.group(1):
                sender_name = fwd_match.group(1).strip()
            sender_email = fwd_match.group(2).lower()
        else:
            fwd_match2 = re.search(r"From:\s*([a-zA-Z0-9._%+-]+@s4carlisle\.com)", body_text, re.IGNORECASE)
            if fwd_match2:
                sender_email = fwd_match2.group(1).lower()

    # 2. Match Employee in existing users table
    matched_user = None
    if sender_email:
        matched_user = db.query(User).filter(User.email.ilike(sender_email)).first()
        if not matched_user:
            user_part = sender_email.split("@")[0]
            matched_user = db.query(User).filter(User.username.ilike(user_part)).first()

    now = datetime.now(timezone.utc)

    # 3. Thread detection
    parent_ticket = None
    if in_reply_to:
        parent_ticket = db.query(FeedbackTicket).filter(FeedbackTicket.message_id == in_reply_to).first()
    if not parent_ticket and references:
        for ref_id in references.split():
            clean_ref = ref_id.strip()
            parent_ticket = db.query(FeedbackTicket).filter(FeedbackTicket.message_id == clean_ref).first()
            if parent_ticket:
                break

    if not parent_ticket:
        tkt_match = re.search(r"TKT-\d{8}-\d{4}", clean_subj)
        if tkt_match:
            parent_ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == tkt_match.group(0)).first()

    # If reply to existing ticket, append message into parent_ticket
    if parent_ticket:
        messages = list(parent_ticket.messages or [])
        messages.append({
            "id": len(messages) + 1,
            "direction": "inbound",
            "sender_email": sender_email,
            "recipient_email": settings.IMAP_USER_INKFLOW if mailbox_key == "inkflow" else settings.IMAP_USER_PEOPLEHUB,
            "subject": clean_subj,
            "body_text": body_text,
            "body_html": body_html,
            "sent_at": now.isoformat(),
            "is_internal_note": False,
        })
        parent_ticket.messages = messages

        if attachments_to_save:
            cur_atts = list(parent_ticket.attachments or [])
            cur_atts.extend(attachments_to_save)
            parent_ticket.attachments = cur_atts

        if parent_ticket.status in ("resolved", "replied", "fixed"):
            parent_ticket.status = "reopened"
        parent_ticket.updated_at = now

        db.commit()
        return {"action": "reply_appended", "ticket_id": parent_ticket.ticket_id}

    # 4. Create new ticket in single table
    new_ticket_id = generate_ticket_id(db)
    first_msg = {
        "id": 1,
        "direction": "inbound",
        "sender_email": sender_email,
        "recipient_email": settings.IMAP_USER_INKFLOW if mailbox_key == "inkflow" else settings.IMAP_USER_PEOPLEHUB,
        "subject": clean_subj,
        "body_text": body_text,
        "body_html": body_html,
        "sent_at": now.isoformat(),
        "is_internal_note": False,
    }

    ticket = FeedbackTicket(
        ticket_id=new_ticket_id,
        message_id=message_id,
        references_header=f"{in_reply_to} {references}".strip() or None,
        sender_name=sender_name,
        sender_email=sender_email,
        employee_id=matched_user.id if matched_user else None,
        subject=clean_subj,
        body_text=body_text,
        body_html=body_html,
        department=matched_user.team if (matched_user and matched_user.team) else "General Support",
        priority="medium",
        status="new",
        mailbox=mailbox_key,
        created_at=now,
        updated_at=now,
        messages=[first_msg],
        attachments=attachments_to_save,
        comments=[],
        assignments=[],
        status_history=[{
            "id": 1,
            "from_status": None,
            "to_status": "new",
            "changed_by_name": "System",
            "changed_at": now.isoformat(),
            "note": "Ticket created via incoming email",
        }],
    )
    db.add(ticket)
    db.commit()
    return {"action": "ticket_created", "ticket_id": ticket.ticket_id}


def ingest_support_emails(db: Session, mailbox_key: str = "inkflow") -> Dict[str, Any]:
    user = settings.IMAP_USER_INKFLOW if mailbox_key == "inkflow" else settings.IMAP_USER_PEOPLEHUB

    if settings.USE_GRAPH_API and settings.AZURE_CLIENT_ID and settings.AZURE_CLIENT_SECRET:
        from app.services.ms_graph_service import ingest_emails_via_graph
        return ingest_emails_via_graph(db=db, mailbox_email=user, mailbox_key=mailbox_key)

    password = settings.IMAP_PASS_INKFLOW if mailbox_key == "inkflow" else settings.IMAP_PASS_PEOPLEHUB
    if not password:
        logger.warning(f"IMAP password for {mailbox_key} ({user}) is not configured.")
        return {"status": "skipped", "message": "IMAP password not configured", "created": 0, "appended": 0}

    stats = {"created": 0, "appended": 0, "duplicates": 0, "errors": None}

    try:
        ssl_context = ssl.create_default_context()
        ssl_context.check_hostname = False
        ssl_context.verify_mode = ssl.CERT_NONE
        imap_host = "imap.gmail.com" if user.endswith("@gmail.com") else settings.IMAP_HOST
        imap_port = 993 if user.endswith("@gmail.com") else settings.IMAP_PORT
        clean_pass = password.replace(" ", "")
        mail = imaplib.IMAP4_SSL(imap_host, imap_port, ssl_context=ssl_context, timeout=20)
        mail.login(user, clean_pass)
        mail.select("INBOX")

        status, data = mail.search(None, "UNSEEN")
        if status != "OK" or not data or not data[0]:
            mail.logout()
            return {"status": "ok", "message": "No unread emails", "created": 0, "appended": 0}

        email_ids = data[0].split()
        for e_id in email_ids:
            fetch_status, msg_data = mail.fetch(e_id, "(RFC822)")
            if fetch_status != "OK" or not msg_data:
                continue

            for part in msg_data:
                if isinstance(part, tuple):
                    res = process_single_email(part[1], mailbox_key, db)
                    if res.get("action") == "ticket_created":
                        stats["created"] += 1
                    elif res.get("action") == "reply_appended":
                        stats["appended"] += 1
                    elif res.get("action") == "duplicate_skipped":
                        stats["duplicates"] += 1

        mail.logout()
    except Exception as exc:
        logger.error(f"IMAP poll error: {exc}")
        stats["errors"] = str(exc)

    return {
        "status": "ok" if not stats["errors"] else "error",
        "mailbox": mailbox_key,
        "created": stats["created"],
        "appended": stats["appended"],
        "duplicates": stats["duplicates"],
        "error": stats["errors"],
    }
