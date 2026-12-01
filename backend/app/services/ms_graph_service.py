import os
import base64
import re
import logging
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
import requests
import urllib3
from sqlalchemy.orm import Session
from app.config import settings
from app.models.ticket import FeedbackTicket
from app.models.user import User

urllib3.disable_warnings()

logger = logging.getLogger("crm_ms_graph")

TOKEN_URL_TEMPLATE = "https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"
GRAPH_BASE_URL = "https://graph.microsoft.com/v1.0"


def get_graph_access_token() -> str:
    tenant_id = settings.AZURE_TENANT_ID
    client_id = settings.AZURE_CLIENT_ID
    client_secret = settings.AZURE_CLIENT_SECRET

    if not tenant_id or not client_id or not client_secret:
        raise ValueError("Azure AD Tenant ID, Client ID, and Client Secret must be configured in environment.")

    token_url = TOKEN_URL_TEMPLATE.format(tenant_id=tenant_id)
    payload = {
        "client_id": client_id,
        "client_secret": client_secret,
        "scope": "https://graph.microsoft.com/.default",
        "grant_type": "client_credentials",
    }
    headers = {"Content-Type": "application/x-www-form-urlencoded"}

    response = requests.post(token_url, data=payload, headers=headers, timeout=15, verify=False)
    if response.status_code != 200:
        raise RuntimeError(f"Azure AD authentication failed [{response.status_code}]: {response.text}")

    data = response.json()
    token = data.get("access_token")
    if not token:
        raise RuntimeError(f"No access_token returned by Azure AD: {data}")

    return token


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


def fetch_graph_messages(token: str, mailbox_email: str) -> List[Dict[str, Any]]:
    endpoint = f"{GRAPH_BASE_URL}/users/{mailbox_email}/mailFolders/Inbox/messages"
    params = {
        "$filter": "isRead eq false",
        "$top": 25,
        "$select": "id,internetMessageId,subject,from,toRecipients,body,receivedDateTime,hasAttachments,conversationId",
        "$expand": "attachments($select=id,name,contentType,size,isInline)",
    }
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    response = requests.get(endpoint, headers=headers, params=params, timeout=20, verify=False)
    if response.status_code != 200:
        raise RuntimeError(f"Failed to fetch emails via Microsoft Graph API [{response.status_code}]: {response.text}")
    return response.json().get("value", [])


def mark_message_as_read(token: str, mailbox_email: str, message_id: str):
    endpoint = f"{GRAPH_BASE_URL}/users/{mailbox_email}/messages/{message_id}"
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    requests.patch(endpoint, headers=headers, json={"isRead": True}, timeout=10, verify=False)


def ingest_emails_via_graph(db: Session, mailbox_email: str, mailbox_key: str = "inkflow") -> Dict[str, Any]:
    stats = {"created": 0, "appended": 0, "duplicates": 0, "errors": None}

    try:
        token = get_graph_access_token()
    except Exception as exc:
        logger.error(f"Graph auth failed: {exc}")
        return {"status": "error", "error": str(exc), "created": 0, "appended": 0}

    try:
        messages = fetch_graph_messages(token, mailbox_email)
        for msg in messages:
            internet_message_id = msg.get("internetMessageId")
            if internet_message_id:
                existing_t = db.query(FeedbackTicket).filter(FeedbackTicket.message_id == internet_message_id).first()
                if existing_t:
                    stats["duplicates"] += 1
                    mark_message_as_read(token, mailbox_email, msg.get("id"))
                    continue

            from_dict = msg.get("from", {}).get("emailAddress", {})
            sender_email = (from_dict.get("address") or "").strip().lower()
            sender_name = from_dict.get("name") or sender_email
            subject = msg.get("subject") or "(No Subject)"
            body_dict = msg.get("body", {})
            body_content_type = body_dict.get("contentType", "text")
            body_raw = body_dict.get("content", "")

            body_text = re.sub(r"<[^>]+>", " ", body_raw).strip() if body_content_type == "html" else body_raw
            body_html = body_raw if body_content_type == "html" else None

            # Match employee
            matched_user = None
            if sender_email:
                matched_user = db.query(User).filter(User.email.ilike(sender_email)).first()
                if not matched_user:
                    user_part = sender_email.split("@")[0]
                    matched_user = db.query(User).filter(User.username.ilike(user_part)).first()

            # Process attachments
            attachments_list = []
            if msg.get("hasAttachments") and "attachments" in msg:
                for idx, att in enumerate(msg["attachments"], start=1):
                    attachments_list.append({
                        "id": idx,
                        "filename": att.get("name") or "attachment",
                        "content_type": att.get("contentType"),
                        "file_data": att.get("contentBytes"),
                        "file_size": att.get("size") or 0,
                    })

            now = datetime.now(timezone.utc)

            # Check thread by subject
            parent_ticket = None
            tkt_match = re.search(r"TKT-\d{8}-\d{4}", subject)
            if tkt_match:
                parent_ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == tkt_match.group(0)).first()

            if parent_ticket:
                msgs = list(parent_ticket.messages or [])
                msgs.append({
                    "id": len(msgs) + 1,
                    "direction": "inbound",
                    "sender_email": sender_email,
                    "recipient_email": mailbox_email,
                    "subject": subject,
                    "body_text": body_text,
                    "body_html": body_html,
                    "sent_at": now.isoformat(),
                    "is_internal_note": False,
                })
                parent_ticket.messages = msgs

                if attachments_list:
                    cur_atts = list(parent_ticket.attachments or [])
                    cur_atts.extend(attachments_list)
                    parent_ticket.attachments = cur_atts

                if parent_ticket.status in ("resolved", "replied", "fixed"):
                    parent_ticket.status = "reopened"
                parent_ticket.updated_at = now
                db.commit()
                stats["appended"] += 1
            else:
                new_tkt_id = generate_ticket_id(db)
                first_msg = {
                    "id": 1,
                    "direction": "inbound",
                    "sender_email": sender_email,
                    "recipient_email": mailbox_email,
                    "subject": subject,
                    "body_text": body_text,
                    "body_html": body_html,
                    "sent_at": now.isoformat(),
                    "is_internal_note": False,
                }
                ticket = FeedbackTicket(
                    ticket_id=new_tkt_id,
                    message_id=internet_message_id,
                    sender_name=sender_name,
                    sender_email=sender_email,
                    employee_id=matched_user.id if matched_user else None,
                    subject=subject,
                    body_text=body_text,
                    body_html=body_html,
                    department=matched_user.team if (matched_user and matched_user.team) else "General Support",
                    priority="medium",
                    status="new",
                    mailbox=mailbox_key,
                    created_at=now,
                    updated_at=now,
                    messages=[first_msg],
                    attachments=attachments_list,
                    comments=[],
                    assignments=[],
                    status_history=[{
                        "id": 1,
                        "from_status": None,
                        "to_status": "new",
                        "changed_by_name": "System",
                        "changed_at": now.isoformat(),
                        "note": "Ticket created via Microsoft Graph API",
                    }],
                )
                db.add(ticket)
                db.commit()
                stats["created"] += 1

            mark_message_as_read(token, mailbox_email, msg.get("id"))

    except Exception as exc:
        logger.error(f"Graph poll error: {exc}")
        stats["errors"] = str(exc)

    return {
        "status": "ok" if not stats["errors"] else "error",
        "mailbox": mailbox_key,
        "created": stats["created"],
        "appended": stats["appended"],
        "duplicates": stats["duplicates"],
        "error": stats["errors"],
    }


def send_reply_via_graph(
    ticket_id_str: str,
    body_text: str,
    body_html: Optional[str],
    sent_by_user_id: Optional[int],
    db: Session,
) -> Dict[str, Any]:
    ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == ticket_id_str).first()
    if not ticket:
        raise ValueError(f"Ticket {ticket_id_str} not found")

    token = get_graph_access_token()
    is_inkflow = ticket.mailbox == "inkflow"
    from_email = settings.SUPPORT_EMAIL_INKFLOW if is_inkflow else settings.SUPPORT_EMAIL_PEOPLEHUB

    clean_subj = ticket.subject if ticket.subject.lower().startswith("re:") else f"Re: {ticket.subject}"
    subject = clean_subj if ticket.ticket_id in clean_subj else f"{clean_subj} [#{ticket.ticket_id}]"

    email_payload = {
        "message": {
            "subject": subject,
            "body": {
                "contentType": "HTML" if body_html else "Text",
                "content": body_html or body_text,
            },
            "toRecipients": [{"emailAddress": {"address": ticket.sender_email}}],
        },
        "saveToSentItems": "true",
    }

    endpoint = f"{GRAPH_BASE_URL}/users/{from_email}/sendMail"
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    response = requests.post(endpoint, headers=headers, json=email_payload, timeout=20, verify=False)
    if response.status_code not in (200, 202):
        raise RuntimeError(f"Microsoft Graph API sendMail failed [{response.status_code}]: {response.text}")

    now = datetime.now(timezone.utc)
    msgs = list(ticket.messages or [])
    msgs.append({
        "id": len(msgs) + 1,
        "direction": "outbound",
        "sender_email": from_email,
        "recipient_email": ticket.sender_email,
        "subject": subject,
        "body_text": body_text,
        "body_html": body_html,
        "sent_at": now.isoformat(),
        "is_internal_note": False,
        "sent_by_name": "Support Team",
    })
    ticket.messages = msgs
    ticket.status = "replied"
    ticket.replied_at = now
    ticket.updated_at = now

    hist = list(ticket.status_history or [])
    hist.insert(0, {
        "id": len(hist) + 1,
        "from_status": ticket.status,
        "to_status": "replied",
        "changed_by_name": "Support Team",
        "changed_at": now.isoformat(),
        "note": f"Email reply sent to {ticket.sender_email} via Microsoft Graph API",
    })
    ticket.status_history = hist

    db.commit()
    return {
        "status": "success",
        "ticket_id": ticket.ticket_id,
        "recipient": ticket.sender_email,
        "subject": subject,
        "sent_at": now.isoformat(),
    }
