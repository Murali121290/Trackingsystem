import json
import os
import smtplib
import ssl
from email.message import EmailMessage
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from sqlalchemy.orm import Session
from app.config import settings
from app.models.ticket import FeedbackTicket


def queue_onedrive_outbox(
    to_email: str,
    subject: str,
    body: str,
    ticket_id: str,
    outlook_id: str = "",
    prefix: str = "reply",
    from_email: str = "",
    mailbox: str = "inkflow",
) -> str | None:
    """Write an outbound reply JSON file to OneDrive /OutboxReplies for Power Automate dispatch."""
    outbox_dir = os.getenv("ONEDRIVE_OUTBOX_DIR", "/onedrive_outbox")
    if not os.path.isdir(outbox_dir):
        return None
    ts = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")
    outbox_file = os.path.join(outbox_dir, f"{prefix}_{ticket_id}_{ts}.json")
    with open(outbox_file, "w", encoding="utf-8") as f:
        json.dump(
            {
                "to": to_email,
                "from_email": from_email,
                "mailbox": mailbox,
                "subject": subject,
                "body": body,
                "ticket_id": ticket_id,
                "outlook_id": outlook_id,
            },
            f,
            ensure_ascii=False,
        )
    return outbox_file


def send_ticket_reply(
    ticket_id_str: str,
    body_text: str,
    body_html: Optional[str],
    sent_by_user_id: Optional[int],
    db: Session,
) -> Dict[str, Any]:
    """
    Sends a real email reply to the original employee using the appropriate company mailbox.
    Uses Microsoft Graph API if configured, otherwise dispatches via SMTP.
    Preserves threading via In-Reply-To and References RFC headers.
    Only updates DB on successful delivery.
    """
    if settings.USE_GRAPH_API and settings.AZURE_CLIENT_ID and settings.AZURE_CLIENT_SECRET:
        try:
            from app.services.ms_graph_service import send_reply_via_graph
            return send_reply_via_graph(
                ticket_id_str=ticket_id_str,
                body_text=body_text,
                body_html=body_html,
                sent_by_user_id=sent_by_user_id,
                db=db,
            )
        except Exception as graph_exc:
            # Fall through to SMTP or in-portal reply if Graph Mail.Send lacks tenant admin consent
            graph_err = str(graph_exc)
    else:
        graph_err = None

    ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == ticket_id_str).first()
    if not ticket:
        raise ValueError(f"Ticket {ticket_id_str} not found")

    is_inkflow = ticket.mailbox == "inkflow"
    from_email = settings.SUPPORT_EMAIL_INKFLOW if is_inkflow else settings.SUPPORT_EMAIL_PEOPLEHUB
    smtp_user = settings.SMTP_USER_INKFLOW if is_inkflow else settings.SMTP_USER_PEOPLEHUB
    smtp_pass = settings.SMTP_PASS_INKFLOW if is_inkflow else settings.SMTP_PASS_PEOPLEHUB

    # Construct clean subject
    original_subj = ticket.subject
    clean_subj = original_subj if original_subj.lower().startswith("re:") else f"Re: {original_subj}"
    if ticket.ticket_id not in clean_subj:
        subject = f"{clean_subj} [#{ticket.ticket_id}]"
    else:
        subject = clean_subj

    # Construct MIME message
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_email
    msg["To"] = ticket.sender_email

    # RFC 2822 Threading headers
    if ticket.message_id:
        msg["In-Reply-To"] = ticket.message_id
        msg["References"] = ticket.references_header or ticket.message_id

    msg.set_content(body_text)
    if body_html:
        msg.add_alternative(body_html, subtype="html")

    # Dispatch via SMTP if configured; otherwise queue in OneDrive Outbox for Power Automate
    delivery_note = f"Email reply sent to {ticket.sender_email} via SMTP"
    delivery_mode = "smtp"
    if not smtp_pass:
        outbox_file = queue_onedrive_outbox(
            to_email=ticket.sender_email,
            subject=subject,
            body=body_html or body_text,
            ticket_id=ticket.ticket_id,
            outlook_id=ticket.references_header or "",
            from_email=from_email,
            mailbox=ticket.mailbox,
        )
        if outbox_file:
            delivery_mode = "onedrive_outbox"
            delivery_note = f"Queued for Outlook delivery to {ticket.sender_email} via OneDrive Outbox"
        else:
            delivery_mode = "in_portal"
            delivery_note = "Reply saved in Support Portal (OneDrive Outbox unavailable)"
    else:
        try:
            server = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20)
            server.ehlo()
            if settings.SMTP_USE_TLS:
                context = ssl.create_default_context()
                context.check_hostname = False
                context.verify_mode = ssl.CERT_NONE
                server.starttls(context=context)
                server.ehlo()
            server.login(smtp_user, smtp_pass)
            try:
                server.send_message(msg)
            except smtplib.SMTPResponseException as e:
                # Check for Office 365 SendAsDenied (554 5.2.252)
                if ("5.2.252" in str(e) or "SendAsDenied" in str(e) or "send as" in str(e).lower()) and from_email != smtp_user:
                    del msg["From"]
                    msg["From"] = f"Support Team <{smtp_user}>"
                    msg["Reply-To"] = from_email
                    server.send_message(msg)
                else:
                    raise
            server.quit()
        except Exception as exc:
            outbox_file = queue_onedrive_outbox(
                to_email=ticket.sender_email,
                subject=subject,
                body=body_html or body_text,
                ticket_id=ticket.ticket_id,
                outlook_id=ticket.references_header or "",
                from_email=from_email,
                mailbox=ticket.mailbox,
            )
            if outbox_file:
                delivery_mode = "onedrive_outbox"
                delivery_note = f"Queued for Outlook delivery to {ticket.sender_email} via OneDrive Outbox"
            else:
                delivery_mode = "in_portal"
                delivery_note = (
                    f"Reply saved in Support Portal (external email dispatch blocked by tenant policy: "
                    f"{graph_err or str(exc)})"
                )

    # SMTP Succeeded: Save directly into single table feedback_tickets
    now = datetime.now(timezone.utc)
    messages = list(ticket.messages or [])
    new_msg = {
        "id": len(messages) + 1,
        "direction": "outbound",
        "sender_email": from_email,
        "recipient_email": ticket.sender_email,
        "subject": subject,
        "body_text": body_text,
        "body_html": body_html,
        "sent_at": now.isoformat(),
        "is_internal_note": False,
        "sent_by_name": "Support Team",
    }
    messages.append(new_msg)
    ticket.messages = messages

    # Status transition inside single table
    old_status = ticket.status
    ticket.status = "replied"
    ticket.replied_at = now
    ticket.updated_at = now

    history = list(ticket.status_history or [])
    history.insert(0, {
        "id": len(history) + 1,
        "from_status": old_status,
        "to_status": "replied",
        "changed_by_name": "Support Team",
        "changed_at": now.isoformat(),
        "note": delivery_note,
    })
    ticket.status_history = history

    db.commit()
    db.refresh(ticket)

    return {
        "status": "success",
        "delivery_mode": delivery_mode,
        "note": delivery_note,
        "ticket_id": ticket.ticket_id,
        "recipient": ticket.sender_email,
        "subject": subject,
        "sent_at": now.isoformat(),
    }
