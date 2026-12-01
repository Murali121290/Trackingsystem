"""Dedicated background worker to poll Excel (OneDrive/Power Automate) & mailboxes continuously."""
import os
import time
import logging
from app.database import SessionLocal
from app.services.excel_ingestor import ingest_excel_tickets, ingest_inbox_json_files
from app.services.email_ingestor import ingest_support_emails
from app.config import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("crm_poller")

EXCEL_PATH = os.getenv("EXCEL_TICKETS_PATH", "/onedrive/SupportTickets.xlsx")
INBOX_DIR = os.getenv("ONEDRIVE_INBOX_DIR", "/onedrive_inbox")
POLL_INTERVAL = int(os.getenv("EXCEL_POLL_INTERVAL_SECONDS", "3"))

logger.info(f"Starting CRM Email Poller (InboxDir: {INBOX_DIR}, Excel: {EXCEL_PATH}, Interval: {POLL_INTERVAL}s)...")

while True:
    try:
        db = SessionLocal()
        res_json = ingest_inbox_json_files(db, INBOX_DIR)
        if res_json.get("created", 0) > 0 or res_json.get("appended", 0) > 0:
            logger.info(
                f"Inbox JSON ingest: created={res_json['created']}, appended={res_json['appended']}"
            )

        if os.getenv("ENABLE_EXCEL_POLL", "false").lower() == "true":
            res_excel = ingest_excel_tickets(db, EXCEL_PATH)
            if res_excel.get("created", 0) > 0 or res_excel.get("appended", 0) > 0:
                logger.info(
                    f"Excel ingest: created={res_excel['created']}, appended={res_excel['appended']}"
                )
            elif res_excel.get("errors"):
                logger.warning(f"Excel ingest warning: {res_excel['errors']}")

        # Only attempt IMAP if explicitly enabled
        if os.getenv("ENABLE_IMAP_POLL", "false").lower() == "true":
            ingest_support_emails(db, "inkflow")
            ingest_support_emails(db, "peoplehub")

        db.close()
    except Exception as exc:
        logger.error(f"Error during polling: {exc}")
    time.sleep(POLL_INTERVAL)
