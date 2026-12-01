<div align="center">

# S4C CRM

Support Ticket & Email Tracking Platform

![Frontend](https://img.shields.io/badge/Frontend-React%2018-blue)
![Backend](https://img.shields.io/badge/Backend-FastAPI-009688)
![Database](https://img.shields.io/badge/Database-PostgreSQL-336791)
![UI](https://img.shields.io/badge/UI-TailwindCSS-38B2AC)

</div>

---

## 📖 Overview

**S4C CRM** is an internal support ticket and email tracking platform for **S4Carlisle** (**Ninja Inkflow** & **PeopleHub** support). It connects Microsoft 365 Outlook with a real-time PostgreSQL (`cms_db`) dashboard via a **Power Automate + OneDrive JSON bridge**, enabling seamless ticket ingestion, developer assignment, in-thread email replies, and role-based access control.

---

## ✨ Key Features

- **Live Outlook Integration:** Automatically ingests support emails from `supportninjainkflow@s4carlisle.com` and `supportpeoplehub@s4carlisle.com`, sends instant ticket acknowledgments, and dispatches replies in-thread via Power Automate (`Reply to email (V3)`).
- **Role-Based Access Control (RBAC):** Supports **Admin**, **Manager**, and **Employee** access levels synced with Inkflow, with tailored views and permissions.
- **Raised vs. Assigned Tracking:** Employees and developers can filter between **Raised by Me** and **Assigned to Me**, with clear row badges and **Seen by Developer** timestamps.
- **Smart Workflow Automation:** One-click **Start Working** (`Pending` → `In Progress`), **Mark Fixed**, auto-`In Progress` on internal notes, and delete protection for assigned tickets.
- **Clean Employee Experience:** Regular employees see only incoming/outgoing email conversations, keeping internal developer notes and audit logs private.
- **Real-Time KPI Dashboard:** Live metrics for **Total**, **New Emails**, **Unassigned**, **Pending Dev**, **In Progress**, **Replied**, and **Resolved** tickets.

---

## 🏗️ Architecture

```text
D:\CRM\
├── backend/
│   ├── app/
│   │   ├── config.py                  # Environment & mailbox configuration
│   │   ├── database.py                # SQLAlchemy engine & session (cms_db)
│   │   ├── main.py                    # FastAPI app & router registration
│   │   ├── models/                    # FeedbackTicket & User ORM models
│   │   ├── routes/tickets.py          # REST API (/api/v1/tickets, /stats, /assign, /reply, /poll)
│   │   ├── schemas/ticket.py          # Pydantic schemas
│   │   └── services/
│   │       ├── excel_ingestor.py      # OneDrive /InboxEmails JSON ingestion & auto-ack
│   │       ├── email_sender.py        # Outbound reply & /OutboxReplies queuing
│   │       ├── ticket_service.py      # Ticket queries, RBAC, assignment, delete & status rules
│   │       └── ms_graph_service.py    # Optional Microsoft Graph API integration
│   ├── poller.py                      # Background worker (crm_worker)
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/client.ts              # Axios API client
│   │   ├── context/UserContext.tsx    # User & role/access-level context
│   │   ├── components/                # Modals, ConversationTimeline, StatCard, StatusBadge
│   │   └── pages/                     # DashboardPage, TicketDetailPage
│   ├── Dockerfile
│   └── nginx.conf
├── docker-compose.yml                 # crm_frontend (7000), crm_backend (8000), crm_worker
└── .env                               # Local environment config (ignored by Git)
```

---

## 🚀 Quick Start (Docker)

1. Configure `D:\CRM\.env` with your PostgreSQL `DATABASE_URL`, `ONEDRIVE_ROOT`, and support mailbox addresses.
2. Build the frontend and start all containers:
   ```powershell
   cd D:\CRM\frontend
   npm run build
   cd D:\CRM
   docker compose up -d --build
   ```
3. Open **`http://localhost:7000`** in your browser.
