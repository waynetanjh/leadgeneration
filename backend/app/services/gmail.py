import base64
from email.mime.text import MIMEText
from typing import List

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from sqlalchemy.orm import Session

from app.models.user import User


def get_gmail_service(user: User):
    credentials = Credentials(
        token=user.google_access_token,
        refresh_token=user.google_refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=None,  # Set from config if refresh needed
        client_secret=None,
    )
    return build("gmail", "v1", credentials=credentials)


def fetch_emails_needing_response(db: Session, user: User, max_results: int = 50) -> List[dict]:
    """Fetch recent emails from Gmail that likely need a response."""
    service = get_gmail_service(user)

    results = service.users().messages().list(
        userId="me",
        q="is:inbox -from:me",
        maxResults=max_results,
    ).execute()

    messages = results.get("messages", [])
    emails = []

    for msg_ref in messages:
        msg = service.users().messages().get(
            userId="me", id=msg_ref["id"], format="full"
        ).execute()

        headers = {h["name"]: h["value"] for h in msg["payload"]["headers"]}

        body = ""
        payload = msg["payload"]
        if "parts" in payload:
            for part in payload["parts"]:
                if part["mimeType"] == "text/plain" and "data" in part.get("body", {}):
                    body = base64.urlsafe_b64decode(part["body"]["data"]).decode("utf-8")
                    break
        elif "body" in payload and "data" in payload["body"]:
            body = base64.urlsafe_b64decode(payload["body"]["data"]).decode("utf-8")

        emails.append({
            "gmail_id": msg["id"],
            "thread_id": msg.get("threadId"),
            "subject": headers.get("Subject", "(No Subject)"),
            "sender": headers.get("From", "Unknown"),
            "snippet": msg.get("snippet", ""),
            "body": body,
            "received_at": msg.get("internalDate"),
        })

    return emails


def send_reply(user: User, email_gmail_id: str, thread_id: str, to: str, subject: str, body: str):
    """Send an email reply via Gmail API."""
    service = get_gmail_service(user)

    message = MIMEText(body)
    message["to"] = to
    message["subject"] = f"Re: {subject}" if not subject.startswith("Re:") else subject
    message["In-Reply-To"] = email_gmail_id
    message["References"] = email_gmail_id

    raw = base64.urlsafe_b64encode(message.as_bytes()).decode("utf-8")

    service.users().messages().send(
        userId="me",
        body={"raw": raw, "threadId": thread_id},
    ).execute()


def send_new_email(user: User, to: str, subject: str, body: str):
    """Send a fresh outreach email (not a reply) via Gmail API."""
    service = get_gmail_service(user)

    message = MIMEText(body)
    message["to"] = to
    message["subject"] = subject

    raw = base64.urlsafe_b64encode(message.as_bytes()).decode("utf-8")

    service.users().messages().send(
        userId="me",
        body={"raw": raw},
    ).execute()
