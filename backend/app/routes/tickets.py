from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.ticket import (
    DashboardStatsOut,
    TicketDetailOut,
    AssignTicketRequest,
    StatusUpdateRequest,
    InternalCommentRequest,
    ReplyEmailRequest,
    DeveloperWorkload,
)
from app.services.ticket_service import (
    get_dashboard_stats,
    list_tickets,
    get_ticket_detail,
    assign_ticket,
    update_ticket_status,
    add_internal_comment,
    get_available_developers,
)
from app.services.email_sender import send_ticket_reply
from app.services.email_ingestor import ingest_support_emails
from app.services.excel_ingestor import ingest_excel_tickets, ingest_inbox_json_files

router = APIRouter(prefix="/api/v1", tags=["Support Tickets"])


@router.get("/tickets/stats", response_model=DashboardStatsOut)
def fetch_dashboard_stats(
    user_email: Optional[str] = Query(None, description="Current user email for role-based counts"),
    user_role: Optional[str] = Query(None, description="Current user role (Admin vs Employee)"),
    user_id: Optional[int] = Query(None, description="Current user ID"),
    db: Session = Depends(get_db),
):
    """Fetch live counts for Total, New, Unassigned, Pending, In Progress, Resolved from cms_db."""
    return get_dashboard_stats(
        db=db,
        user_email=user_email,
        user_role=user_role,
        user_id=user_id,
    )


@router.get("/tickets")
def fetch_tickets(
    search: Optional[str] = Query(None, description="Search ticket ID, sender, email, subject"),
    status: Optional[str] = Query("all", description="Filter by status (all, new, unassigned, pending, in_progress, resolved)"),
    priority: Optional[str] = Query("all", description="Filter by priority (low, medium, high, critical)"),
    department: Optional[str] = Query("all", description="Filter by department"),
    assigned_to_id: Optional[int] = Query(None, description="Filter by assigned developer ID"),
    mailbox: Optional[str] = Query("all", description="Filter by mailbox: inkflow or peoplehub"),
    scope: Optional[str] = Query("all", description="Employee view filter: all, raised, or assigned"),
    user_email: Optional[str] = Query(None, description="Current user email for role-based view"),
    user_role: Optional[str] = Query(None, description="Current user role (Admin vs Employee)"),
    user_id: Optional[int] = Query(None, description="Current user ID"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Fetch paginated ticket list from real database with dynamic filters and role-based restrictions."""
    return list_tickets(
        db=db,
        search=search,
        status=status,
        priority=priority,
        department=department,
        assigned_to_id=assigned_to_id,
        mailbox=mailbox,
        scope=scope,
        user_email=user_email,
        user_role=user_role,
        user_id=user_id,
        page=page,
        page_size=page_size,
    )


@router.get("/tickets/{ticket_id}", response_model=TicketDetailOut)
def fetch_ticket_detail(
    ticket_id: str,
    viewer_id: Optional[int] = Query(None, description="ID of user viewing the ticket"),
    db: Session = Depends(get_db),
):
    """Fetch single ticket details, employee profile match, and full conversation timeline."""
    t = get_ticket_detail(db, ticket_id, viewer_id=viewer_id)
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Ticket {ticket_id} not found")
    return t


@router.delete("/tickets/{ticket_id}")
def delete_ticket_endpoint(
    ticket_id: str,
    user_role: Optional[str] = Query(None),
    user_email: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Delete an unassigned ticket. Blocked if already assigned to a developer."""
    from app.services.ticket_service import delete_ticket

    try:
        return delete_ticket(db, ticket_id, user_role=user_role, user_email=user_email)
    except PermissionError as pe:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(pe))
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))


@router.post("/tickets/{ticket_id}/assign")
def assign_ticket_endpoint(
    ticket_id: str,
    payload: AssignTicketRequest,
    db: Session = Depends(get_db),
):
    """Assign or reassign developer from real users database."""
    try:
        return assign_ticket(
            db=db,
            ticket_id_str=ticket_id,
            developer_id=payload.developer_id,
            support_agent_id=payload.support_agent_id,
            notes=payload.notes,
        )
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))


@router.patch("/tickets/{ticket_id}/status")
def update_status_endpoint(
    ticket_id: str,
    payload: StatusUpdateRequest,
    db: Session = Depends(get_db),
):
    """Update ticket status with state transition audit logging."""
    try:
        return update_ticket_status(
            db=db,
            ticket_id_str=ticket_id,
            new_status=payload.status,
            changed_by_id=payload.changed_by_id,
            reason=payload.reason,
        )
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))


@router.post("/tickets/{ticket_id}/comments")
def add_internal_comment_endpoint(
    ticket_id: str,
    payload: InternalCommentRequest,
    db: Session = Depends(get_db),
):
    """Add a private internal comment (never sent to employee via email)."""
    try:
        return add_internal_comment(
            db=db,
            ticket_id_str=ticket_id,
            author_id=payload.author_id,
            comment_text=payload.comment,
        )
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc))


@router.post("/tickets/{ticket_id}/reply")
def send_reply_endpoint(
    ticket_id: str,
    payload: ReplyEmailRequest,
    db: Session = Depends(get_db),
):
    """
    Send a real email reply to the employee using the configured support mailbox via SMTP.
    Preserves threading headers. Only marks ticket as 'replied' on successful delivery.
    """
    try:
        return send_ticket_reply(
            ticket_id_str=ticket_id,
            body_text=payload.body_text,
            body_html=payload.body_html,
            sent_by_user_id=payload.sent_by_user_id,
            db=db,
        )
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(ve))
    except RuntimeError as re:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(re))
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Unexpected error: {str(exc)}")


@router.get("/developers", response_model=list[DeveloperWorkload])
def list_available_developers(db: Session = Depends(get_db)):
    """List real developers from users table with their current active workload count."""
    return get_available_developers(db)


@router.post("/poll")
def manual_email_poll(
    mailbox: Optional[str] = Query("all", description="inkflow, peoplehub, or all"),
    db: Session = Depends(get_db),
):
    """Trigger on-demand poll for OneDrive InboxEmails, Excel bridge, and support mailboxes."""
    results = {
        "inbox_json": ingest_inbox_json_files(db),
    }
    if os.getenv("ENABLE_EXCEL_POLL", "false").lower() == "true":
        results["excel"] = ingest_excel_tickets(db)
    return {"status": "completed", "results": results}


from pydantic import BaseModel
import base64
import os
import re

class WebhookAttachmentPayload(BaseModel):
    filename: str
    content_base64: str
    content_type: Optional[str] = None

class WebhookEmailPayload(BaseModel):
    sender_name: Optional[str] = None
    sender_email: str
    subject: str
    body_text: Optional[str] = None
    body_html: Optional[str] = None
    mailbox: Optional[str] = "peoplehub"
    message_id: Optional[str] = None
    in_reply_to: Optional[str] = None
    department: Optional[str] = None
    priority: Optional[str] = "medium"
    attachments: Optional[list[WebhookAttachmentPayload]] = []


@router.post("/webhook/incoming-email")
def webhook_incoming_email(
    payload: WebhookEmailPayload,
    db: Session = Depends(get_db),
):
    """
    Webhook endpoint to ingest emails directly from Power Automate,
    Outlook rules, email gateways, or external forwarders.
    Supports email threading, attachments, and employee profile matching.
    """
    from datetime import datetime, timezone
    import uuid
    from app.models.ticket import FeedbackTicket
    from app.models.user import User
    from app.services.ms_graph_service import generate_ticket_id
    from app.config import settings

    # 1. Deduplication check
    msg_id = payload.message_id or f"<webhook-{uuid.uuid4()}@s4carlisle.com>"
    existing = db.query(FeedbackTicket).filter(FeedbackTicket.message_id == msg_id).first()
    if existing:
        return {"status": "skipped", "reason": "duplicate_message_id", "ticket_id": existing.ticket_id}

    # 2. Check if sender exists in cms_db users table
    sender_email_clean = payload.sender_email.strip().lower()
    matched_user = db.query(User).filter(User.email.ilike(sender_email_clean)).first()
    if not matched_user:
        user_part = sender_email_clean.split("@")[0]
        matched_user = db.query(User).filter(User.username.ilike(user_part)).first()

    now = datetime.now(timezone.utc)

    # 3. Thread detection: check in_reply_to or subject for existing ticket ID
    parent_ticket = None
    if payload.in_reply_to:
        parent_ticket = db.query(FeedbackTicket).filter(FeedbackTicket.message_id == payload.in_reply_to).first()

    if not parent_ticket:
        tkt_match = re.search(r"TKT-\d{8}-\d{4}", payload.subject)
        if tkt_match:
            parent_ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == tkt_match.group(0)).first()

    # If it's a reply to an existing ticket, append message directly into single table
    if parent_ticket:
        messages = list(parent_ticket.messages or [])
        new_msg = {
            "id": len(messages) + 1,
            "direction": "inbound",
            "sender_email": sender_email_clean,
            "recipient_email": f"support{payload.mailbox}@s4carlisle.com",
            "subject": payload.subject,
            "body_text": payload.body_text or "",
            "body_html": payload.body_html,
            "sent_at": now.isoformat(),
            "is_internal_note": False,
        }
        messages.append(new_msg)
        parent_ticket.messages = messages

        # Reopen if closed/resolved
        if parent_ticket.status in ("resolved", "replied", "fixed"):
            parent_ticket.status = "reopened"
        parent_ticket.updated_at = now

        # Save attachments directly inside single table
        if payload.attachments:
            cur_atts = list(parent_ticket.attachments or [])
            for att in payload.attachments:
                cur_atts.append({
                    "id": len(cur_atts) + 1,
                    "filename": att.filename,
                    "content_type": att.content_type,
                    "file_data": att.content_base64,
                    "file_size": len(att.content_base64),
                })
            parent_ticket.attachments = cur_atts

        db.commit()
        return {
            "status": "success",
            "action": "reply_appended",
            "ticket_id": parent_ticket.ticket_id,
            "employee_matched": matched_user.full_name if matched_user else None,
            "updated_at": now.isoformat(),
        }

    # 4. Create new ticket in the single table
    new_ticket_id = generate_ticket_id(db)

    first_msg = {
        "id": 1,
        "direction": "inbound",
        "sender_email": sender_email_clean,
        "recipient_email": f"support{payload.mailbox}@s4carlisle.com",
        "subject": payload.subject,
        "body_text": payload.body_text or "",
        "body_html": payload.body_html,
        "sent_at": now.isoformat(),
        "is_internal_note": False,
    }

    attachments_list = []
    if payload.attachments:
        for idx, att in enumerate(payload.attachments, start=1):
            attachments_list.append({
                "id": idx,
                "filename": att.filename,
                "content_type": att.content_type,
                "file_data": att.content_base64,
                "file_size": len(att.content_base64),
            })

    ticket = FeedbackTicket(
        ticket_id=new_ticket_id,
        message_id=msg_id,
        references_header=payload.in_reply_to,
        sender_name=payload.sender_name or (matched_user.full_name if matched_user else sender_email_clean),
        sender_email=sender_email_clean,
        employee_id=matched_user.id if matched_user else None,
        subject=payload.subject,
        body_text=payload.body_text or "",
        body_html=payload.body_html,
        department=payload.department or (matched_user.team if (matched_user and matched_user.team) else "General Support"),
        priority=payload.priority or "medium",
        status="new",
        mailbox=payload.mailbox or "peoplehub",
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
            "note": "Ticket created via incoming email",
        }],
    )
    db.add(ticket)
    db.commit()

    return {
        "status": "success",
        "action": "ticket_created",
        "ticket_id": ticket.ticket_id,
        "employee_matched": matched_user.full_name if matched_user else None,
        "created_at": now.isoformat(),
    }
