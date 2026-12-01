import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from apscheduler.schedulers.background import BackgroundScheduler
from app.config import settings
from app.database import engine, Base, SessionLocal
from app.routes.tickets import router as tickets_router
from app.services.email_ingestor import ingest_support_emails

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("crm_backend")


def run_imap_poll_job():
    """Background recurring task to poll both support mailboxes every minute."""
    db = SessionLocal()
    try:
        # Ingest Inkflow support mailbox
        res_ink = ingest_support_emails(db, "inkflow")
        # Ingest PeopleHub support mailbox
        res_ph = ingest_support_emails(db, "peoplehub")
        logger.debug(f"IMAP Poll run: inkflow={res_ink.get('created', 0)} new, peoplehub={res_ph.get('created', 0)} new")
    except Exception as e:
        logger.error(f"Error during IMAP scheduled poll: {e}")
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure tables exist
    Base.metadata.create_all(bind=engine)
    logger.info("Connected to cms_db and verified support ticket tables.")

    # Initialize APScheduler for periodic IMAP email checking
    scheduler = BackgroundScheduler()
    scheduler.add_job(
        run_imap_poll_job,
        "interval",
        seconds=settings.IMAP_POLL_INTERVAL_SECONDS,
        id="support_email_poller",
        replace_existing=True,
    )
    scheduler.start()
    logger.info(f"Background IMAP poller started (interval: {settings.IMAP_POLL_INTERVAL_SECONDS}s).")

    yield

    scheduler.shutdown()
    logger.info("IMAP background poller stopped.")


app = FastAPI(
    title="Email Ticket Management CRM",
    description="Database-driven internal support & feedback management system connected to cms_db",
    version="1.0.0",
    lifespan=lifespan,
)

# Enable CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(tickets_router)

# Mount frontend dist if present
import os
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

frontend_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))
if not os.path.exists(frontend_dist):
    frontend_dist = "/app/frontend/dist"

if os.path.exists(frontend_dist):
    assets_dir = os.path.join(frontend_dist, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api") or full_path in ("docs", "openapi.json", "redoc"):
            return None
        candidate = os.path.join(frontend_dist, full_path)
        if os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(frontend_dist, "index.html"))
else:
    @app.get("/")
    def root():
        return {
            "status": "online",
            "app": "Email Ticket Management CRM",
            "database": "cms_db (PostgreSQL)",
            "endpoints": {
                "stats": "/api/v1/tickets/stats",
                "tickets": "/api/v1/tickets",
                "developers": "/api/v1/developers",
                "poll": "/api/v1/poll",
                "docs": "/docs",
            },
        }
