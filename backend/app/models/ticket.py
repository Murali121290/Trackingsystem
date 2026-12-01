from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    String,
    DateTime,
    Boolean,
    BigInteger,
    Text,
    ForeignKey,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship
from app.database import Base


def utc_now():
    return datetime.now(timezone.utc)


class FeedbackTicket(Base):
    """
    Single consolidated table for all CRM Support tickets.
    All messages, email threads, replies, attachments, assignments,
    comments, and status history are stored directly within this table.
    """
    __tablename__ = "feedback_tickets"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    ticket_id = Column(String(30), unique=True, nullable=False, index=True)
    message_id = Column(Text, unique=True, nullable=True, index=True)
    references_header = Column(Text, nullable=True)

    sender_name = Column(String(255), nullable=True)
    sender_email = Column(String(255), nullable=False, index=True)
    employee_id = Column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    subject = Column(Text, nullable=False)
    body_text = Column(Text, nullable=True)
    body_html = Column(Text, nullable=True)

    department = Column(String(100), nullable=True)
    priority = Column(String(20), nullable=False, default="medium", server_default="medium")
    status = Column(String(30), nullable=False, default="new", server_default="new", index=True)
    mailbox = Column(String(50), nullable=False, default="inkflow", server_default="inkflow", index=True)

    # Assignment fields
    assigned_to_id = Column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    assigned_to_name = Column(String(255), nullable=True)
    assigned_by_id = Column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    assigned_by_name = Column(String(255), nullable=True)
    assigned_at = Column(DateTime(timezone=True), nullable=True)
    assignment_notes = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=utc_now, server_default=func.now(), index=True)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now())
    replied_at = Column(DateTime(timezone=True), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    # Consolidated JSONB document fields: All child records stored in this same table!
    messages = Column(JSONB, default=list, server_default="[]")
    attachments = Column(JSONB, default=list, server_default="[]")
    comments = Column(JSONB, default=list, server_default="[]")
    assignments = Column(JSONB, default=list, server_default="[]")
    status_history = Column(JSONB, default=list, server_default="[]")

    # Relationships
    employee = relationship("User", foreign_keys=[employee_id])
    assigned_to = relationship("User", foreign_keys=[assigned_to_id])
    assigned_by = relationship("User", foreign_keys=[assigned_by_id])
