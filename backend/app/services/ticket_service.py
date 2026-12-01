from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, func
from app.models.ticket import FeedbackTicket
from app.models.user import User


def get_dashboard_stats(
    db: Session,
    user_email: Optional[str] = None,
    user_role: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Dict[str, int]:
    """Execute live count queries against cms_db - with RBAC filtering for normal users."""
    base_filter = []
    if user_role and user_role.lower() != "admin" and user_email:
        clean_email = user_email.strip().lower()
        conds = [FeedbackTicket.sender_email.ilike(f"%{clean_email}%")]
        if user_id:
            conds.append(FeedbackTicket.assigned_to_id == user_id)
        base_filter.append(or_(*conds))

    def q(cond=None):
        query = db.query(func.count(FeedbackTicket.id))
        for f in base_filter:
            query = query.filter(f)
        if cond is not None:
            query = query.filter(cond)
        return query.scalar() or 0

    total = q()
    new_t = q(FeedbackTicket.status == "new")
    unassigned = q(
        or_(FeedbackTicket.status == "unassigned", and_(FeedbackTicket.status == "new", FeedbackTicket.assigned_to_id.is_(None)))
    )
    pending = q(FeedbackTicket.status == "pending")
    in_progress = q(FeedbackTicket.status == "in_progress")
    resolved = q(FeedbackTicket.status == "resolved")
    replied = q(FeedbackTicket.status == "replied")
    assigned_to_me = q(FeedbackTicket.assigned_to_id == user_id) if user_id else 0

    return {
        "total_tickets": total,
        "new_tickets": new_t,
        "unassigned_tickets": unassigned,
        "pending_tickets": pending,
        "in_progress_tickets": in_progress,
        "resolved_tickets": resolved,
        "replied_tickets": replied,
        "assigned_to_me_tickets": assigned_to_me,
    }


def list_tickets(
    db: Session,
    search: Optional[str] = None,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    department: Optional[str] = None,
    assigned_to_id: Optional[int] = None,
    mailbox: Optional[str] = None,
    scope: Optional[str] = None,
    user_email: Optional[str] = None,
    user_role: Optional[str] = None,
    user_id: Optional[int] = None,
    page: int = 1,
    page_size: int = 20,
) -> Dict[str, Any]:
    query = db.query(FeedbackTicket)

    # Role-based restriction: Non-admin users only see tickets they raised or are assigned to
    if user_role and user_role.lower() != "admin" and user_email:
        clean_email = user_email.strip().lower()
        norm_scope = (scope or "all").strip().lower()
        if norm_scope == "raised":
            query = query.filter(FeedbackTicket.sender_email.ilike(f"%{clean_email}%"))
        elif norm_scope == "assigned":
            if user_id:
                query = query.filter(FeedbackTicket.assigned_to_id == user_id)
            else:
                query = query.filter(FeedbackTicket.id == -1)
        else:
            conds = [FeedbackTicket.sender_email.ilike(f"%{clean_email}%")]
            if user_id:
                conds.append(FeedbackTicket.assigned_to_id == user_id)
            query = query.filter(or_(*conds))

    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            or_(
                FeedbackTicket.ticket_id.ilike(s),
                FeedbackTicket.subject.ilike(s),
                FeedbackTicket.sender_email.ilike(s),
                FeedbackTicket.sender_name.ilike(s),
            )
        )

    if status and status.lower() != "all":
        if status.lower() == "unassigned":
            query = query.filter(
                or_(
                    FeedbackTicket.status == "unassigned",
                    and_(FeedbackTicket.assigned_to_id.is_(None), FeedbackTicket.status.in_(["new", "unassigned"]))
                )
            )
        else:
            query = query.filter(FeedbackTicket.status == status.lower())

    if priority and priority.lower() != "all":
        query = query.filter(FeedbackTicket.priority == priority.lower())

    if department and department.lower() != "all":
        query = query.filter(FeedbackTicket.department.ilike(f"%{department.strip()}%"))

    if assigned_to_id:
        query = query.filter(FeedbackTicket.assigned_to_id == assigned_to_id)

    if mailbox and mailbox.lower() != "all":
        query = query.filter(FeedbackTicket.mailbox == mailbox.lower())

    total_count = query.count()
    tickets = query.order_by(FeedbackTicket.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()

    rows = []
    for t in tickets:
        assigned_name = t.assigned_to_name or (t.assigned_to.full_name if t.assigned_to else None)
        rows.append({
            "id": t.id,
            "ticket_id": t.ticket_id,
            "sender_name": t.sender_name,
            "sender_email": t.sender_email,
            "subject": t.subject,
            "department": t.department,
            "priority": t.priority,
            "status": t.status,
            "mailbox": t.mailbox,
            "assigned_to_id": t.assigned_to_id,
            "assigned_to_name": assigned_name,
            "created_at": t.created_at,
            "updated_at": t.updated_at,
            "replied_at": t.replied_at,
        })

    return {
        "items": rows,
        "total": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size if page_size else 1,
    }


def get_ticket_detail(
    db: Session,
    ticket_id_str: str,
    viewer_id: Optional[int] = None,
) -> Optional[Dict[str, Any]]:
    t = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == ticket_id_str).first()
    if not t:
        return None

    # Track when the assigned developer first opens the ticket (keeps status as pending)
    if viewer_id and t.assigned_to_id == viewer_id and t.assignments:
        assignments = [dict(a) for a in t.assignments]
        if not assignments[0].get("seen_at"):
            assignments[0]["seen_at"] = datetime.now(timezone.utc).isoformat()
            t.assignments = assignments
            db.commit()

    emp = t.employee
    assigned_name = t.assigned_to_name or (t.assigned_to.full_name if t.assigned_to else None)
    assigned_by = t.assigned_by_name or (t.assigned_by.full_name if t.assigned_by else None)

    return {
        "id": t.id,
        "ticket_id": t.ticket_id,
        "message_id": t.message_id,
        "sender_name": t.sender_name,
        "sender_email": t.sender_email,
        "employee_id": t.employee_id,
        "employee_full_name": emp.full_name if emp else None,
        "employee_role": emp.role if emp else None,
        "employee_team": emp.team if emp else None,
        "subject": t.subject,
        "body_text": t.body_text,
        "body_html": t.body_html,
        "department": t.department,
        "priority": t.priority,
        "status": t.status,
        "mailbox": t.mailbox,
        "assigned_to_id": t.assigned_to_id,
        "assigned_to_name": assigned_name,
        "assigned_by_name": assigned_by,
        "assigned_at": t.assigned_at,
        "assignment_notes": t.assignment_notes,
        "created_at": t.created_at,
        "updated_at": t.updated_at,
        "replied_at": t.replied_at,
        "resolved_at": t.resolved_at,
        # Consolidated document lists stored directly in the single table
        "messages": t.messages or [],
        "attachments": t.attachments or [],
        "comments": t.comments or [],
        "assignments": t.assignments or [],
        "status_history": t.status_history or [],
    }


def assign_ticket(
    db: Session,
    ticket_id_str: str,
    developer_id: int,
    support_agent_id: Optional[int],
    notes: Optional[str],
) -> Dict[str, Any]:
    ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == ticket_id_str).first()
    if not ticket:
        raise ValueError(f"Ticket {ticket_id_str} not found")

    dev = db.query(User).filter(User.id == developer_id).first()
    if not dev:
        raise ValueError(f"Developer with ID {developer_id} not found in database")

    now = datetime.now(timezone.utc)
    dev_name = dev.full_name

    # Update ticket assignment fields
    old_status = ticket.status
    ticket.assigned_to_id = developer_id
    ticket.assigned_to_name = dev_name
    ticket.assigned_by_id = support_agent_id
    ticket.assigned_at = now
    ticket.assignment_notes = notes
    ticket.status = "pending" if old_status in ("new", "unassigned") else ticket.status
    ticket.updated_at = now

    # Update assignments list inside single table
    assignments = list(ticket.assignments or [])
    for a in assignments:
        a["is_active"] = False

    assignments.insert(0, {
        "id": len(assignments) + 1,
        "developer_id": developer_id,
        "developer_name": dev_name,
        "assigned_at": now.isoformat(),
        "notes": notes,
        "is_active": True,
    })
    ticket.assignments = assignments

    # Record history inside single table
    history = list(ticket.status_history or [])
    history.insert(0, {
        "id": len(history) + 1,
        "from_status": old_status,
        "to_status": ticket.status,
        "changed_by_name": "Support Team",
        "changed_at": now.isoformat(),
        "note": f"Assigned to {dev_name}. Notes: {notes or 'None'}",
    })
    ticket.status_history = history

    db.commit()
    return {
        "status": "success",
        "ticket_id": ticket.ticket_id,
        "assigned_to": dev_name,
        "assigned_at": now.isoformat(),
        "ticket_status": ticket.status,
    }


def update_ticket_status(
    db: Session,
    ticket_id_str: str,
    new_status: str,
    changed_by_id: Optional[int],
    reason: Optional[str],
) -> Dict[str, Any]:
    valid_statuses = {"new", "unassigned", "pending", "in_progress", "fixed", "verification", "replied", "resolved", "reopened"}
    if new_status.lower() not in valid_statuses:
        raise ValueError(f"Invalid status: {new_status}")

    ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == ticket_id_str).first()
    if not ticket:
        raise ValueError(f"Ticket {ticket_id_str} not found")

    now = datetime.now(timezone.utc)
    old_status = ticket.status
    ticket.status = new_status.lower()
    ticket.updated_at = now
    if new_status.lower() == "resolved":
        ticket.resolved_at = now

    history = list(ticket.status_history or [])
    history.insert(0, {
        "id": len(history) + 1,
        "from_status": old_status,
        "to_status": ticket.status,
        "changed_by_name": "System",
        "changed_at": now.isoformat(),
        "note": reason or f"Status changed from {old_status} to {ticket.status}",
    })
    ticket.status_history = history

    db.commit()
    return {
        "status": "success",
        "ticket_id": ticket.ticket_id,
        "from_status": old_status,
        "to_status": ticket.status,
        "updated_at": now.isoformat(),
    }


def add_internal_comment(
    db: Session,
    ticket_id_str: str,
    author_id: int,
    comment_text: str,
) -> Dict[str, Any]:
    ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == ticket_id_str).first()
    if not ticket:
        raise ValueError(f"Ticket {ticket_id_str} not found")

    author = db.query(User).filter(User.id == author_id).first()
    author_name = author.full_name if author else "Staff"

    now = datetime.now(timezone.utc)
    comments = list(ticket.comments or [])
    new_cmt = {
        "id": len(comments) + 1,
        "author_id": author_id,
        "author_name": author_name,
        "comment": comment_text,
        "created_at": now.isoformat(),
    }
    comments.append(new_cmt)
    ticket.comments = comments
    ticket.updated_at = now

    # Automatically move Pending -> In Progress when developer/staff posts a comment
    if ticket.status == "pending":
        ticket.status = "in_progress"
        history = list(ticket.status_history or [])
        history.insert(0, {
            "id": len(history) + 1,
            "from_status": "pending",
            "to_status": "in_progress",
            "changed_by_name": author_name,
            "changed_at": now.isoformat(),
            "note": f"Work started ({author_name} added a comment)",
        })
        ticket.status_history = history

    db.commit()
    return {
        "id": new_cmt["id"],
        "ticket_id": ticket.ticket_id,
        "author_name": author_name,
        "comment": comment_text,
        "created_at": now.isoformat(),
    }


def get_available_developers(db: Session) -> List[Dict[str, Any]]:
    """
    Retrieve real developers from cms_db users table.
    Calculate current active workload (open tickets not in resolved/replied).
    """
    users = db.query(User).filter(User.active_status == True).order_by(User.first_name.asc()).all()

    # Get active ticket counts grouped by assigned_to_id
    workload_counts = dict(
        db.query(
            FeedbackTicket.assigned_to_id,
            func.count(FeedbackTicket.id)
        )
        .filter(
            FeedbackTicket.assigned_to_id.isnot(None),
            ~FeedbackTicket.status.in_(["resolved", "replied"])
        )
        .group_by(FeedbackTicket.assigned_to_id)
        .all()
    )

    result = []
    for u in users:
        result.append({
            "id": u.id,
            "username": u.username,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role,
            "team": u.team,
            "active_ticket_count": workload_counts.get(u.id, 0),
        })

    return result


def delete_ticket(
    db: Session,
    ticket_id_str: str,
    user_role: Optional[str] = None,
    user_email: Optional[str] = None,
) -> Dict[str, Any]:
    ticket = db.query(FeedbackTicket).filter(FeedbackTicket.ticket_id == ticket_id_str).first()
    if not ticket:
        raise ValueError(f"Ticket {ticket_id_str} not found")

    if ticket.assigned_to_id is not None:
        raise ValueError("Cannot delete a ticket that is already assigned to a developer.")

    if not user_role or user_role.lower() != "admin":
        clean_email = (user_email or "").strip().lower()
        if not clean_email or clean_email not in (ticket.sender_email or "").lower():
            raise PermissionError("You can only delete unassigned tickets that you raised.")

    db.delete(ticket)
    db.commit()
    return {"status": "deleted", "ticket_id": ticket_id_str}
