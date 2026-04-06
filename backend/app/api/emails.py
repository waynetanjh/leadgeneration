from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.models.email import Email
from app.schemas.email import EmailOut, UpdateDraftRequest
from app.services.gmail import fetch_emails_needing_response, send_reply
from app.services.llm import generate_email_response

router = APIRouter(prefix="/api/emails", tags=["emails"])


def get_user(user_id: int, db: Session) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get("/", response_model=List[EmailOut])
def list_emails(user_id: int, db: Session = Depends(get_db)):
    """List all stored emails for the user."""
    return db.query(Email).filter(Email.user_id == user_id).order_by(Email.received_at.desc()).all()


@router.post("/fetch", response_model=List[EmailOut])
def fetch_new_emails(user_id: int, db: Session = Depends(get_db)):
    """Fetch new emails from Gmail and store them."""
    user = get_user(user_id, db)

    raw_emails = fetch_emails_needing_response(db, user)
    new_emails = []

    for raw in raw_emails:
        existing = db.query(Email).filter(Email.gmail_id == raw["gmail_id"]).first()
        if existing:
            continue

        received_at = None
        if raw.get("received_at"):
            received_at = datetime.fromtimestamp(int(raw["received_at"]) / 1000, tz=timezone.utc)

        email = Email(
            user_id=user.id,
            gmail_id=raw["gmail_id"],
            thread_id=raw.get("thread_id"),
            subject=raw.get("subject"),
            sender=raw.get("sender"),
            snippet=raw.get("snippet"),
            body=raw.get("body"),
            status="pending",
            received_at=received_at,
        )
        db.add(email)
        new_emails.append(email)

    db.commit()
    for e in new_emails:
        db.refresh(e)

    return new_emails


@router.post("/{email_id}/generate", response_model=EmailOut)
def generate_draft(email_id: int, guidance: str = "", db: Session = Depends(get_db)):
    """Generate a draft response using the LLM."""
    email = db.query(Email).filter(Email.id == email_id).first()
    if not email:
        raise HTTPException(status_code=404, detail="Email not found")

    draft = generate_email_response(
        sender=email.sender or "Unknown",
        subject=email.subject or "",
        body=email.body or email.snippet or "",
        guidance=guidance,
    )

    email.draft_response = draft
    email.status = "drafted"
    db.commit()
    db.refresh(email)
    return email


@router.put("/{email_id}/draft", response_model=EmailOut)
def update_draft(email_id: int, req: UpdateDraftRequest, db: Session = Depends(get_db)):
    """Update the draft response text."""
    email = db.query(Email).filter(Email.id == email_id).first()
    if not email:
        raise HTTPException(status_code=404, detail="Email not found")

    email.draft_response = req.draft_response
    db.commit()
    db.refresh(email)
    return email


@router.post("/{email_id}/send", response_model=EmailOut)
def send_email(email_id: int, user_id: int, db: Session = Depends(get_db)):
    """Send the approved draft reply."""
    email = db.query(Email).filter(Email.id == email_id).first()
    if not email:
        raise HTTPException(status_code=404, detail="Email not found")
    if not email.draft_response:
        raise HTTPException(status_code=400, detail="No draft response to send")

    user = get_user(user_id, db)

    send_reply(
        user=user,
        email_gmail_id=email.gmail_id,
        thread_id=email.thread_id or "",
        to=email.sender or "",
        subject=email.subject or "",
        body=email.draft_response,
    )

    email.status = "sent"
    db.commit()
    db.refresh(email)
    return email
