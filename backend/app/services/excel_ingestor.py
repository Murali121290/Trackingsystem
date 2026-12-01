import hashlib
import html
import json
import logging
import os
import re
import shutil
from datetime import datetime, timezone
from email.utils import parseaddr
from typing import Any, Dict

import openpyxl
from sqlalchemy.orm import Session

from app.config import settings
from app.models.ticket import FeedbackTicket
from app.models.user import User
from app.services.email_sender import queue_onedrive_outbox
from app.services.ms_graph_service import generate_ticket_id

logger = logging.getLogger("crm_excel_ingestor")

DEFAULT_EXCEL_PATH = os.getenv("EXCEL_TICKETS_PATH", "/onedrive/SupportTickets.xlsx")
DEFAULT_INBOX_DIR = os.getenv("ONEDRIVE_INBOX_DIR", "/onedrive_inbox")


def _clean_html(raw: str) -> tuple[str, str | None]:
    if not raw:
        return "", None
    # Excel encodes carriage returns (\r) as _x000D_
    s = str(raw).replace("_x000D_", "\n").replace("\r\n", "\n").replace("\r", "\n").strip()
    if "<" in s and ">" in s:
        text = re.sub(r"<(script|style|head)[^>]*>.*?</\1>", " ", s, flags=re.IGNORECASE | re.DOTALL)
        # Preserve line breaks from block/line-break HTML tags
        text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
        text = re.sub(r"</(p|div|li|tr|h[1-6]|blockquote)>", "\n", text, flags=re.IGNORECASE)
        text = re.sub(r"<[^>]+>", " ", text)
        text = html.unescape(text)
        # Clean spaces per line while preserving line breaks
        lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
        cleaned = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
        return cleaned, s
    cleaned = re.sub(r"\n{3,}", "\n\n", s).strip()
    return cleaned, None


def _parse_sender(raw_name: Any, raw_email: Any) -> tuple[str, str]:
    email_str = str(raw_email or "").strip()
    name_str = str(raw_name or "").strip()
    parsed_name, parsed_addr = parseaddr(email_str)
    addr = (parsed_addr or email_str).strip().lower()
    if not name_str or name_str.lower() == addr:
        name_str = parsed_name or addr
    return name_str, addr


def ingest_excel_tickets(db: Session, excel_path: str = DEFAULT_EXCEL_PATH) -> Dict[str, Any]:
    """Read rows from OneDrive-synced SupportTickets.xlsx and create/append tickets in cms_db."""
    stats: Dict[str, Any] = {"created": 0, "appended": 0, "duplicates": 0, "errors": None}

    if not os.path.exists(excel_path):
        stats["errors"] = f"Excel file not found at {excel_path}"
        return stats

    try:
        wb = openpyxl.load_workbook(excel_path, read_only=True, data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True))
        wb.close()
    except Exception as exc:
        logger.error(f"Failed to read Excel file {excel_path}: {exc}")
        stats["errors"] = str(exc)
        return stats

    if not rows or len(rows) < 2:
        return stats

    headers = [str(h or "").strip().lower() for h in rows[0]]
    col_idx = {name: i for i, name in enumerate(headers) if name}

    def get_col(row: tuple, *candidates: str) -> Any:
        for cand in candidates:
            idx = col_idx.get(cand.lower())
            if idx is not None and idx < len(row):
                return row[idx]
        return None

    for row in rows[1:]:
        if not row or all(cell is None or str(cell).strip() == "" for cell in row):
            continue

        raw_name = get_col(row, "sendername", "sender_name", "from")
        raw_email = get_col(row, "senderemail", "sender_email", "from")
        raw_subject = get_col(row, "subject")
        raw_body = get_col(row, "body", "bodypreview", "body_text")
        raw_received = get_col(row, "receivedtime", "received_time", "received")

        sender_name, sender_email = _parse_sender(raw_name, raw_email)
        subject = str(raw_subject or "(No Subject)").strip()
        body_text, body_html = _clean_html(str(raw_body or ""))
        received_str = str(raw_received or "").strip()

        if not sender_email and not subject:
            continue

        _ingest_single_email(
            db=db,
            sender_name=sender_name,
            sender_email=sender_email,
            subject=subject,
            body_text=body_text,
            body_html=body_html,
            received_str=received_str,
            source_note="Ticket ingested from Outlook via Power Automate Excel",
            stats=stats,
        )

    return stats


def _resolve_attachments_and_cid(
    body_html: str | None,
    raw_attachments: Any,
) -> tuple[str | None, list[dict]]:
    """Resolve cid: inline images in body_html and build attachment records."""
    if not raw_attachments or not isinstance(raw_attachments, list):
        return body_html, []

    att_records: list[dict] = []
    cid_map: dict[str, str] = {}

    for idx, att in enumerate(raw_attachments, start=1):
        if not isinstance(att, dict):
            continue
        name = att.get("name") or att.get("Name") or f"attachment_{idx}"
        ctype = att.get("contentType") or att.get("ContentType") or "application/octet-stream"
        cbytes = att.get("contentBytes") or att.get("ContentBytes") or ""
        cid = (att.get("contentId") or att.get("ContentId") or "").strip("<>")
        size = att.get("size") or att.get("Size") or (len(cbytes) * 3 // 4 if cbytes else 0)

        if cid and cbytes:
            cid_map[cid] = f"data:{ctype};base64,{cbytes}"
        if name and cbytes:
            # Also map by filename in case Outlook references cid:filename@...
            cid_map[name] = f"data:{ctype};base64,{cbytes}"

        att_records.append({
            "id": idx,
            "filename": name,
            "content_type": ctype,
            "file_data": cbytes,
            "file_size": size,
        })

    if body_html and cid_map:
        def _replace_cid(match: re.Match) -> str:
            cid_val = match.group(1)
            if cid_val in cid_map:
                return f'src="{cid_map[cid_val]}"'
            # Match prefix like image001.png@01DD7CC7...
            fname_part = cid_val.split("@")[0]
            if fname_part in cid_map:
                return f'src="{cid_map[fname_part]}"'
            return match.group(0)

        body_html = re.sub(r'src=["\']cid:([^"\']+)["\']', _replace_cid, body_html, flags=re.IGNORECASE)

    return body_html, att_records


def _ingest_single_email(
    db: Session,
    sender_name: str,
    sender_email: str,
    subject: str,
    body_text: str,
    body_html: str | None,
    received_str: str,
    source_note: str,
    stats: Dict[str, Any],
    attachments: list[dict] | None = None,
    outlook_id: str | None = None,
    explicit_mailbox: str | None = None,
    to_email: str | None = None,
) -> None:
    row_hash = hashlib.sha256(
        f"excel|{sender_email}|{subject}|{received_str}|{body_text[:120]}".encode("utf-8")
    ).hexdigest()[:24]
    msg_id = f"<excel-{row_hash}@s4carlisle.com>"

    existing = db.query(FeedbackTicket).filter(FeedbackTicket.message_id == msg_id).first()
    if existing:
        stats["duplicates"] += 1
        return

    matched_user = None
    if sender_email:
        matched_user = db.query(User).filter(User.email.ilike(sender_email)).first()
        if not matched_user and "@" in sender_email:
            user_part = sender_email.split("@")[0]
            matched_user = db.query(User).filter(User.username.ilike(user_part)).first()

    now = datetime.now(timezone.utc)
    if explicit_mailbox and explicit_mailbox.strip().lower() in ("inkflow", "peoplehub"):
        mailbox = explicit_mailbox.strip().lower()
    elif "peoplehub" in f"{to_email or ''} {subject} {body_text}".lower():
        mailbox = "peoplehub"
    else:
        mailbox = "inkflow"

    parent_ticket = None
    tkt_match = re.search(r"TKT-\d{8}-\d{4}", subject)
    if tkt_match:
        parent_ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == tkt_match.group(0)).first()

    if parent_ticket:
        messages = list(parent_ticket.messages or [])
        if any(m.get("excel_msg_id") == msg_id for m in messages):
            stats["duplicates"] += 1
            return

        messages.append({
            "id": len(messages) + 1,
            "excel_msg_id": msg_id,
            "direction": "inbound",
            "sender_email": sender_email,
            "recipient_email": mailbox,
            "subject": subject,
            "body_text": body_text,
            "body_html": body_html,
            "sent_at": received_str or now.isoformat(),
            "is_internal_note": False,
        })
        parent_ticket.messages = messages
        if parent_ticket.status in ("resolved", "replied", "fixed"):
            parent_ticket.status = "reopened"
        parent_ticket.updated_at = now
        db.commit()
        stats["appended"] += 1
        return

    new_ticket_id = generate_ticket_id(db)
    first_msg = {
        "id": 1,
        "excel_msg_id": msg_id,
        "direction": "inbound",
        "sender_email": sender_email,
        "recipient_email": mailbox,
        "subject": subject,
        "body_text": body_text,
        "body_html": body_html,
        "sent_at": received_str or now.isoformat(),
        "is_internal_note": False,
    }

    ticket = FeedbackTicket(
        ticket_id=new_ticket_id,
        message_id=msg_id,
        references_header=outlook_id,
        sender_name=matched_user.full_name if matched_user else sender_name,
        sender_email=sender_email or "unknown@s4carlisle.com",
        employee_id=matched_user.id if matched_user else None,
        subject=subject,
        body_text=body_text,
        body_html=body_html,
        department=matched_user.team if (matched_user and matched_user.team) else "General Support",
        priority="medium",
        status="new",
        mailbox=mailbox,
        created_at=now,
        updated_at=now,
        messages=[first_msg],
        attachments=attachments or [],
        comments=[],
        assignments=[],
        status_history=[{
            "id": 1,
            "from_status": None,
            "to_status": "new",
            "changed_by_name": "System",
            "changed_at": now.isoformat(),
            "note": source_note,
        }],
    )
    db.add(ticket)
    db.commit()
    stats["created"] += 1

    # Automatic acknowledgment reply for fresh incoming Outlook emails (with loop guards)
    if _should_auto_ack(sender_email, subject, body_text, outlook_id):
        recipient_name = matched_user.full_name if matched_user else (sender_name or "Team")
        ack_subject = f"Re: {subject} [#{new_ticket_id}]"
        ack_text = (
            f"Hi {recipient_name},\n\n"
            f"Thank you for reaching out. Your support ticket #{new_ticket_id} has been received and logged.\n\n"
            f"Our team will review, test, and update you shortly.\n\n"
            f"Best regards,\nSupport Team"
        )
        ack_html = (
            "<div style=\"font-family: sans-serif; line-height: 1.6; color: #334155;\">"
            f"<p>Hi {html.escape(recipient_name)},</p>"
            f"<p>Thank you for reaching out. Your support ticket <strong>#{new_ticket_id}</strong> has been received and logged.</p>"
            "<p>Our team will review, test, and update you shortly.</p>"
            "<p>Best regards,<br/>Support Team</p>"
            "</div>"
        )
        from app.config import settings
        ack_from = settings.SUPPORT_EMAIL_PEOPLEHUB if mailbox == "peoplehub" else settings.SUPPORT_EMAIL_INKFLOW
        queued = queue_onedrive_outbox(
            to_email=sender_email,
            subject=ack_subject,
            body=ack_html,
            ticket_id=new_ticket_id,
            outlook_id=outlook_id or "",
            prefix="ack",
            from_email=ack_from,
            mailbox=mailbox,
        )
        if queued:
            msgs = list(ticket.messages or [])
            msgs.append({
                "id": len(msgs) + 1,
                "direction": "outbound",
                "sender_email": mailbox,
                "recipient_email": sender_email,
                "subject": ack_subject,
                "body_text": ack_text,
                "body_html": ack_html,
                "sent_at": now.isoformat(),
                "is_internal_note": False,
                "sent_by_name": "Auto-Acknowledge",
            })
            ticket.messages = msgs
            hist = list(ticket.status_history or [])
            hist.insert(0, {
                "id": len(hist) + 1,
                "from_status": "new",
                "to_status": "new",
                "changed_by_name": "System",
                "changed_at": now.isoformat(),
                "note": f"Auto-acknowledgment reply queued to {sender_email}",
            })
            ticket.status_history = hist
            db.commit()


def _should_auto_ack(
    sender_email: str,
    subject: str,
    body_text: str,
    outlook_id: str | None,
) -> bool:
    """Prevent auto-reply loops on replies, system emails, or historical rows without outlook_id."""
    if not outlook_id or not sender_email:
        return False
    email_l = sender_email.lower()
    if any(tok in email_l for tok in ("noreply", "no-reply", "mailer-daemon", "postmaster", "supportninjainkflow", "supportpeoplehub")):
        return False
    subj_l = (subject or "").strip().lower()
    if subj_l.startswith(("re:", "fw:", "fwd:", "automatic reply")):
        return False
    body_l = (body_text or "").lower()
    if "has been received and logged" in body_l or "will review, test, and update you shortly" in body_l:
        return False
    return True


def ingest_inbox_json_files(db: Session, inbox_dir: str = DEFAULT_INBOX_DIR) -> Dict[str, Any]:
    """Ingest incoming email JSON files written to OneDrive /InboxEmails by Power Automate."""
    stats: Dict[str, Any] = {"created": 0, "appended": 0, "duplicates": 0, "errors": None}
    if not os.path.isdir(inbox_dir):
        return stats

    processed_dir = os.path.join(inbox_dir, "processed")
    for fname in sorted(os.listdir(inbox_dir)):
        if not fname.lower().endswith(".json"):
            continue
        fpath = os.path.join(inbox_dir, fname)
        if not os.path.isfile(fpath):
            continue
        try:
            with open(fpath, "r", encoding="utf-8-sig") as f:
                data = json.load(f)
            sender_name, sender_email = _parse_sender(
                data.get("sender_name") or data.get("from"),
                data.get("sender_email") or data.get("from"),
            )
            subject = str(data.get("subject") or "(No Subject)").strip()
            body_text, body_html = _clean_html(str(data.get("body") or data.get("body_text") or ""))
            body_html, att_records = _resolve_attachments_and_cid(body_html, data.get("attachments"))
            received_str = str(data.get("received_time") or data.get("receivedTime") or "").strip()
            outlook_id = str(data.get("outlook_id") or data.get("id") or "").strip() or None
            explicit_mailbox = str(data.get("mailbox") or "").strip() or None
            to_email = str(data.get("to") or data.get("to_email") or "").strip() or None
            cc_email = str(data.get("cc") or data.get("cc_email") or "").strip() or None

            # Only ingest emails involving the two configured support addresses
            ph_addr = settings.SUPPORT_EMAIL_PEOPLEHUB.lower()
            ink_addr = settings.SUPPORT_EMAIL_INKFLOW.lower()
            addr_haystack = f"{sender_email} {to_email or ''} {cc_email or ''}".lower()

            if ph_addr in addr_haystack:
                explicit_mailbox = explicit_mailbox or "peoplehub"
            elif ink_addr in addr_haystack:
                explicit_mailbox = explicit_mailbox or "inkflow"
            elif not explicit_mailbox:
                # Skip personal/meeting emails not addressed to or from either support mailbox
                os.makedirs(processed_dir, exist_ok=True)
                shutil.move(fpath, os.path.join(processed_dir, fname))
                continue

            _ingest_single_email(
                db=db,
                sender_name=sender_name,
                sender_email=sender_email,
                subject=subject,
                body_text=body_text,
                body_html=body_html,
                received_str=received_str,
                source_note="Ticket ingested instantly from Outlook via OneDrive Inbox",
                stats=stats,
                attachments=att_records,
                outlook_id=outlook_id,
                explicit_mailbox=explicit_mailbox,
                to_email=to_email,
            )
            os.makedirs(processed_dir, exist_ok=True)
            shutil.move(fpath, os.path.join(processed_dir, fname))
        except Exception as exc:
            logger.error(f"Failed to ingest JSON email {fname}: {exc}")
            stats["errors"] = str(exc)

    return stats
