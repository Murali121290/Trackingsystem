# Enterprise Email Ticket Management System (CRM Module)

This module provides a fully functional, database-driven email feedback and ticket management system connected directly to PostgreSQL (`cms_db` on `127.0.0.1:5433`).

## 1. Architecture

```
d:\CRM\
├── backend\
│   ├── app\
│   │   ├── config.py              # Loads DB URL: postgresql+psycopg2://cms_user:cms_password@127.0.0.1:5433/cms_db, IMAP, SMTP
│   │   ├── database.py            # SQLAlchemy engine, session maker, get_db
│   │   ├── models\
│   │   │   ├── user.py            # Maps to real cms_db `users` table (186+ active employees)
│   │   │   └── ticket.py          # 6 tables: feedback_tickets, messages, assignments, comments, history, attachments
│   │   ├── schemas\
│   │   │   └── ticket.py          # Pydantic v2 schemas
│   │   ├── services\
│   │   │   ├── email_ingestor.py  # IMAP email poller for Inkflow & PeopleHub support mailboxes
│   │   │   ├── email_sender.py    # Real SMTP reply sending with RFC 2822 threading headers
│   │   │   └── ticket_service.py  # Live database queries & developer workload calculations
│   │   ├── routes\
│   │   │   └── tickets.py         # REST API endpoints (/api/v1/tickets, /stats, /assign, /reply, /developers)
│   │   └── main.py                # FastAPI app with CORS & APScheduler recurring email poller
│   ├── init_db.py                 # Verifies and creates all support tables in cms_db
│   ├── requirements.txt
│   ├── .env
│   └── start_backend.bat
├── frontend\
│   ├── src\
│   │   ├── api\client.ts          # Axios API client
│   │   ├── components\
│   │   │   ├── StatCard.tsx       # Live metric cards from DB stats
│   │   │   ├── StatusBadge.tsx    # Color-coded status badges
│   │   │   ├── AssignModal.tsx    # Real developer selector with live active workload
│   │   │   ├── ReplyModal.tsx     # Real email reply composer with SMTP validation
│   │   │   └── ConversationTimeline.tsx # Inbound email, staff notes, and outbound replies
│   │   ├── pages\
│   │   │   ├── DashboardPage.tsx  # Dynamic dashboard cards, search, filters, pagination
│   │   │   └── TicketDetailPage.tsx # Employee profile card, full ticket activity, internal notes
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── start_frontend.bat
└── start_all.bat
```

## 2. Database Integration

All data is fetched from and saved to the actual database (`cms_db` at `127.0.0.1:5433`):
* `feedback_tickets` - Stores tickets, sender details, status, priority, and assignments
* `feedback_messages` - Full message threads (inbound employee emails and outbound support emails)
* `feedback_assignments` - Audit trail of developer assignments and instructions
* `feedback_attachments` - File attachments saved to disk
* `feedback_internal_comments` - Private developer/support comments (strictly isolated from employee emails)
* `feedback_status_history` - Every status transition with timestamp and user tracking
* `email_processing_logs` - IMAP poll diagnostic logs preventing duplicate ticket creation

## 3. How to Run

### Backend:
```bash
cd d:\CRM\backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
API Documentation available at: `http://localhost:8000/docs`

### Frontend:
```bash
cd d:\CRM\frontend
npm run dev
```
UI available at: `http://localhost:3000`

### One-Click Launch:
Double-click `start_all.bat` in the `d:\CRM` root folder.
