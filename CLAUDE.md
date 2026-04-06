# EmailMCP

## Project Overview

Email management application that connects to Gmail via OAuth, uses an LLM to read emails requiring responses, generates draft replies, and lets users approve and send them directly from the app. Also includes a lead-generation feature powered by TinyFish Web Agent — users describe the leads they want in natural language, TinyFish scrapes the web for matching contacts, and the app generates personalized outreach emails to send via Gmail.

## Architecture

```
Frontend (Next.js)  -->  Backend (FastAPI)  -->  Gmail API (OAuth)
                              |                  TinyFish Web Agent API
                         PostgreSQL
                         (Docker)
```

- **Frontend**: Next.js 15 (App Router) — `localhost:3000`
- **Backend**: FastAPI — `localhost:8000`
- **Database**: PostgreSQL 16 — Docker container on `localhost:5432`
- **Auth**: Google OAuth 2.0 (gmail.readonly, gmail.send scopes)
- **LLM**: OpenAI API (OpenAI SDK) for generating email responses and outreach emails
- **Lead Generation**: TinyFish Web Agent API for web scraping leads

## Tech Stack

| Layer      | Technology          |
|------------|---------------------|
| Frontend   | Next.js 15, React 19, TypeScript, Tailwind CSS v4 |
| Backend    | FastAPI, Python 3.11+, SQLAlchemy 2, Alembic, Pydantic v2 |
| Database   | PostgreSQL 16 (Docker) |
| Auth       | Google OAuth 2.0 via google-auth-oauthlib |
| LLM        | OpenAI API via OpenAI Python SDK |
| Leads      | TinyFish Web Agent (REST API via httpx) |

## Project Structure

```
emailmcp/
├── frontend/                   # Next.js app
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx      # Root layout
│   │   │   ├── page.tsx        # Login page (Google OAuth)
│   │   │   ├── globals.css     # Tailwind imports
│   │   │   ├── dashboard/
│   │   │   │   └── page.tsx    # Main dashboard (email list + draft editor)
│   │   │   └── leads/
│   │   │       └── page.tsx    # Lead generation (search, list, outreach emails)
│   │   └── lib/
│   │       └── api.ts          # API client (all backend calls)
│   ├── package.json
│   ├── tsconfig.json
│   ├── next.config.ts
│   └── postcss.config.mjs
├── backend/                    # FastAPI app
│   ├── app/
│   │   ├── main.py             # FastAPI app, CORS, router includes
│   │   ├── api/
│   │   │   ├── auth.py         # /api/auth/* — OAuth login, callback, user info
│   │   │   ├── emails.py       # /api/emails/* — fetch, generate, draft, send
│   │   │   └── leads.py        # /api/leads/* — search, list, outreach, send
│   │   ├── models/
│   │   │   ├── user.py         # User model (OAuth tokens)
│   │   │   ├── email.py        # Email model (gmail_id, body, draft, status)
│   │   │   └── lead.py         # LeadSearch + Lead models
│   │   ├── schemas/
│   │   │   ├── user.py         # UserOut
│   │   │   ├── email.py        # EmailOut, UpdateDraftRequest, etc.
│   │   │   └── lead.py         # LeadOut, LeadSearchOut, etc.
│   │   ├── services/
│   │   │   ├── gmail.py        # Gmail API: fetch emails, send replies, send outreach
│   │   │   ├── llm.py          # OpenAI API: generate draft responses + outreach emails
│   │   │   └── tinyfish.py     # TinyFish Web Agent: lead search + scraping
│   │   └── core/
│   │       ├── config.py       # Settings (pydantic-settings, .env)
│   │       └── database.py     # SQLAlchemy engine, session, Base
│   ├── alembic/                # DB migrations
│   │   ├── env.py
│   │   └── versions/
│   ├── alembic.ini
│   ├── requirements.txt
│   └── .env.example
├── docker-compose.yml          # PostgreSQL container
└── CLAUDE.md
```

## Setup & Commands

### Database (PostgreSQL via Docker)

```bash
docker compose up -d          # Start PostgreSQL
docker compose down           # Stop PostgreSQL
```

### Backend (FastAPI)

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # Then fill in real values
uvicorn app.main:app --reload # Start dev server on :8000
```

Note: Tables are auto-created on startup via `Base.metadata.create_all`. Use Alembic for migrations when schema changes.

### Frontend (Next.js)

```bash
cd frontend
npm install --legacy-peer-deps
npm run dev                   # Start dev server on :3000
npm run build                 # Production build
npm run lint                  # ESLint
```

## API Endpoints

| Method | Path                          | Description                        |
|--------|-------------------------------|------------------------------------|
| GET    | /api/health                   | Health check                       |
| GET    | /api/auth/login               | Returns Google OAuth URL           |
| GET    | /api/auth/callback            | OAuth callback, redirects to frontend |
| GET    | /api/auth/me?user_id=N        | Get current user info              |
| GET    | /api/emails/?user_id=N        | List stored emails                 |
| POST   | /api/emails/fetch?user_id=N   | Fetch new emails from Gmail        |
| POST   | /api/emails/{id}/generate     | Generate AI draft response         |
| PUT    | /api/emails/{id}/draft        | Update draft text                  |
| POST   | /api/emails/{id}/send?user_id=N | Send approved reply              |
| POST   | /api/leads/search?user_id=N   | Start lead search via TinyFish     |
| GET    | /api/leads/searches?user_id=N | List lead searches                 |
| GET    | /api/leads/searches/{id}      | Get search status + results        |
| GET    | /api/leads/?user_id=N         | List all leads                     |
| POST   | /api/leads/{id}/generate-email | Generate outreach email for lead  |
| PUT    | /api/leads/{id}/outreach-email | Update outreach email draft       |
| POST   | /api/leads/{id}/send?user_id=N | Send outreach email via Gmail     |

## Environment Variables

### Backend (`backend/.env`)

```
DATABASE_URL=postgresql://emailmcp:emailmcp@localhost:5432/emailmcp
GOOGLE_CLIENT_ID=<from Google Cloud Console>
GOOGLE_CLIENT_SECRET=<from Google Cloud Console>
GOOGLE_REDIRECT_URI=http://localhost:8000/api/auth/callback
OPENAI_API_KEY=<your key>
FRONTEND_URL=http://localhost:3000
SECRET_KEY=dev-secret-change-in-production
TINYFISH_API_KEY=<your TinyFish API key from agent.tinyfish.ai/api-keys>
```

### Frontend (`frontend/.env.local`)

```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Key Workflows

1. **OAuth Login**: User clicks "Connect with Gmail" on landing page -> redirected to Google OAuth -> backend stores tokens in PostgreSQL -> redirects to `/dashboard?user_id=N`
2. **Fetch Emails**: User clicks "Fetch Emails" -> backend calls Gmail API for unread inbox emails -> stores in DB
3. **Generate Reply**: User selects email, clicks "Generate Draft" -> backend sends to OpenAI API -> draft saved to DB
4. **Edit & Approve**: User edits draft text in textarea, clicks "Save Draft" or "Send Reply"
5. **Send**: Backend sends reply via Gmail API, marks email status as "sent"
6. **Lead Search**: User describes desired leads in natural language -> backend uses OpenAI to generate a search URL + goal -> dispatches TinyFish Web Agent -> results parsed and stored as leads in DB
7. **Lead Outreach**: User selects a lead, clicks "Generate Email" -> backend generates personalized outreach via OpenAI -> user edits and sends via Gmail

## Email Status Flow

`pending` -> `drafted` (after AI generates response) -> `sent` (after user approves and sends)

## Lead Search Status Flow

`searching` -> `completed` (leads found) / `failed` (error occurred)

## Lead Outreach Status Flow

`pending` -> `drafted` (after AI generates outreach email) -> `sent` (after user sends)

## Conventions

- **Backend**: snake_case for Python. Pydantic models for all request/response schemas.
- **Frontend**: TypeScript strict mode. `"use client"` only where needed (pages with interactivity).
- **API**: RESTful endpoints prefixed with `/api`. Return JSON. Use HTTP status codes correctly.
- **Errors**: Never expose stack traces to the client. Log errors server-side, return user-friendly messages.
- **Secrets**: Never commit `.env` files. Use `.env.example` files as templates.
- **Database**: All schema changes go through Alembic migrations for production. Dev uses auto-create.
- **Dependencies**: Use `--legacy-peer-deps` for npm install (React 19 peer dep resolution).

## Current Phase

**Phase 1 (MVP)**: Test Gmail API connectivity — OAuth login, fetch emails, LLM generates responses, user approves and sends. Single-user, local dev only.

**Phase 2 (Leads)**: TinyFish-powered lead generation — user describes leads in natural language, TinyFish scrapes the web, results stored in DB, AI generates personalized outreach emails, user sends via Gmail.
