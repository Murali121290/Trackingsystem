"""Initialize Database Tables in cms_db
Creates the single consolidated feedback_tickets table if it does not already exist.
Safe to run multiple times.
"""
from app.database import engine, Base
from app.models.ticket import FeedbackTicket
from app.models.user import User


def init_db():
    print("Checking and creating support ticket table in cms_db...")
    Base.metadata.create_all(bind=engine)
    print("Single table feedback_tickets verified successfully in cms_db!")


if __name__ == "__main__":
    init_db()
