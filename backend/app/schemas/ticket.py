from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr


class DeveloperWorkload(BaseModel):
    id: int
    username: str
    full_name: str
    email: Optional[str] = None
    role: Optional[str] = None
    team: Optional[str] = None
    active_ticket_count: int

    class Config:
        from_attributes = True


class AssignTicketRequest(BaseModel):
    developer_id: int
    support_agent_id: Optional[int] = None
    notes: Optional[str] = None


class StatusUpdateRequest(BaseModel):
    status: str
    changed_by_id: Optional[int] = None
    reason: Optional[str] = None


class InternalCommentRequest(BaseModel):
    author_id: int
    comment: str


class ReplyEmailRequest(BaseModel):
    body_text: str
    body_html: Optional[str] = None
    sent_by_user_id: Optional[int] = None


class AttachmentOut(BaseModel):
    id: int
    filename: str
    content_type: Optional[str] = None
    file_size: Optional[int] = None
    file_data: Optional[str] = None
    file_path: Optional[str] = None

    class Config:
        from_attributes = True


class MessageOut(BaseModel):
    id: int
    direction: str
    sender_email: Optional[str] = None
    recipient_email: Optional[str] = None
    subject: Optional[str] = None
    body_text: Optional[str] = None
    body_html: Optional[str] = None
    sent_at: Optional[datetime] = None
    is_internal_note: bool
    sent_by_name: Optional[str] = None

    class Config:
        from_attributes = True


class InternalCommentOut(BaseModel):
    id: int
    author_id: int
    author_name: Optional[str] = None
    comment: str
    created_at: datetime

    class Config:
        from_attributes = True


class AssignmentHistoryOut(BaseModel):
    id: int
    developer_id: int
    developer_name: Optional[str] = None
    assigned_by_name: Optional[str] = None
    assigned_at: datetime
    notes: Optional[str] = None
    is_active: bool

    class Config:
        from_attributes = True


class StatusHistoryOut(BaseModel):
    id: int
    from_status: Optional[str] = None
    to_status: str
    changed_by_name: Optional[str] = None
    changed_at: datetime
    note: Optional[str] = None

    class Config:
        from_attributes = True


class TicketListRow(BaseModel):
    id: int
    ticket_id: str
    sender_name: Optional[str] = None
    sender_email: str
    subject: str
    department: Optional[str] = None
    priority: str
    status: str
    mailbox: str
    assigned_to_id: Optional[int] = None
    assigned_to_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    replied_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TicketDetailOut(BaseModel):
    id: int
    ticket_id: str
    message_id: Optional[str] = None
    sender_name: Optional[str] = None
    sender_email: str
    employee_id: Optional[int] = None
    employee_full_name: Optional[str] = None
    employee_role: Optional[str] = None
    employee_team: Optional[str] = None
    subject: str
    body_text: Optional[str] = None
    body_html: Optional[str] = None
    department: Optional[str] = None
    priority: str
    status: str
    mailbox: str
    assigned_to_id: Optional[int] = None
    assigned_to_name: Optional[str] = None
    assigned_by_name: Optional[str] = None
    assigned_at: Optional[datetime] = None
    assignment_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    replied_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    messages: List[MessageOut] = []
    attachments: List[AttachmentOut] = []
    comments: List[InternalCommentOut] = []
    assignments: List[AssignmentHistoryOut] = []
    status_history: List[StatusHistoryOut] = []

    class Config:
        from_attributes = True


class DashboardStatsOut(BaseModel):
    total_tickets: int
    new_tickets: int
    unassigned_tickets: int
    pending_tickets: int
    in_progress_tickets: int
    resolved_tickets: int
    replied_tickets: int
    assigned_to_me_tickets: int = 0
