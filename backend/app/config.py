import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    # Database Configuration (PostgreSQL cms_db)
    # Inside docker network: cms_db:5432 | Outside on host: 127.0.0.1:5433
    default_db_url = (
        "postgresql+psycopg2://cms_user:cms_password@cms_db:5432/cms_db"
        if os.path.exists("/.dockerenv")
        else "postgresql+psycopg2://cms_user:cms_password@127.0.0.1:5433/cms_db"
    )
    DATABASE_URL: str = os.getenv("DATABASE_URL", default_db_url)

    # Application
    APP_NAME: str = "Enterprise Email Ticket Management CRM"
    API_V1_STR: str = "/api/v1"
    DEBUG: bool = os.getenv("DEBUG", "True").lower() == "true"

    # IMAP Configuration (Office 365)
    IMAP_HOST: str = os.getenv("IMAP_HOST", "outlook.office365.com")
    IMAP_PORT: int = int(os.getenv("IMAP_PORT", "993"))
    IMAP_POLL_INTERVAL_SECONDS: int = int(os.getenv("IMAP_POLL_INTERVAL_SECONDS", "60"))

    # Inkflow Support Mailbox
    SUPPORT_EMAIL_INKFLOW: str = os.getenv("SUPPORT_EMAIL_INKFLOW", "supportninjainkflow@s4carlisle.com")
    IMAP_USER_INKFLOW: str = os.getenv("IMAP_USER_INKFLOW", "supportninjainkflow@s4carlisle.com")
    IMAP_PASS_INKFLOW: str = os.getenv("IMAP_PASS_INKFLOW", "")

    # PeopleHub Support Mailbox
    SUPPORT_EMAIL_PEOPLEHUB: str = os.getenv("SUPPORT_EMAIL_PEOPLEHUB", "supportpeoplehub@s4carlisle.com")
    IMAP_USER_PEOPLEHUB: str = os.getenv("IMAP_USER_PEOPLEHUB", "supportpeoplehub@s4carlisle.com")
    IMAP_PASS_PEOPLEHUB: str = os.getenv("IMAP_PASS_PEOPLEHUB", "")

    # SMTP Configuration (Office 365)
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.office365.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USE_TLS: bool = os.getenv("SMTP_USE_TLS", "True").lower() == "true"

    SMTP_USER_INKFLOW: str = os.getenv("SMTP_USER_INKFLOW", "supportninjainkflow@s4carlisle.com")
    SMTP_PASS_INKFLOW: str = os.getenv("SMTP_PASS_INKFLOW", "")

    SMTP_USER_PEOPLEHUB: str = os.getenv("SMTP_USER_PEOPLEHUB", "supportpeoplehub@s4carlisle.com")
    SMTP_PASS_PEOPLEHUB: str = os.getenv("SMTP_PASS_PEOPLEHUB", "")

    # Microsoft Graph API Configuration (Option B - Modern Authentication)
    USE_GRAPH_API: bool = os.getenv("USE_GRAPH_API", "False").lower() in ("true", "1", "yes")
    AZURE_TENANT_ID: str = os.getenv("AZURE_TENANT_ID", "")
    AZURE_CLIENT_ID: str = os.getenv("AZURE_CLIENT_ID", "")
    AZURE_CLIENT_SECRET: str = os.getenv("AZURE_CLIENT_SECRET", "")

    # Attachments Storage Directory
    ATTACHMENTS_DIR: str = os.getenv("ATTACHMENTS_DIR", os.path.join(os.path.dirname(__file__), "..", "uploads"))


settings = Settings()
