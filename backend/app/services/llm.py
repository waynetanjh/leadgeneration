import json
from typing import Optional

from openai import OpenAI

from app.core.config import get_settings


def generate_email_response(sender: str, subject: str, body: str, guidance: str = "") -> str:
    """Use OpenAI to generate a draft email response."""
    settings = get_settings()
    client = OpenAI(api_key=settings.openai_api_key)

    response = client.chat.completions.create(
        model="gpt-4o",
        messages=[
            {
                "role": "system",
                "content": "You are an email assistant. Generate a professional, helpful reply. Keep the response concise and natural. Do not include subject line or headers — just the reply body.",
            },
            {
                "role": "user",
                "content": f"From: {sender}\nSubject: {subject}\n\n{body}\n\n{('User guidance: ' + guidance + chr(10) + chr(10)) if guidance else ''}Write a reply:",
            },
        ],
        max_tokens=1024,
    )

    return response.choices[0].message.content or ""


def generate_outreach_email(
    lead_name: str,
    lead_email: str,
    lead_company: Optional[str],
    lead_job_title: Optional[str],
    lead_website: Optional[str],
    context: str = "",
) -> dict:
    """Generate a personalized outreach email for a lead. Returns {"subject": str, "body": str}."""
    settings = get_settings()
    client = OpenAI(api_key=settings.openai_api_key)

    lead_info = f"Name: {lead_name}\nEmail: {lead_email}"
    if lead_company:
        lead_info += f"\nCompany: {lead_company}"
    if lead_job_title:
        lead_info += f"\nJob Title: {lead_job_title}"
    if lead_website:
        lead_info += f"\nWebsite: {lead_website}"

    response = client.chat.completions.create(
        model="gpt-4o",
        messages=[
            {
                "role": "system",
                "content": (
                    "You are an outreach email assistant. Generate a personalized, professional cold outreach email. "
                    "The email should feel genuine and relevant to the recipient's role and company. "
                    "Keep it concise (3-5 sentences for the body). "
                    "Return ONLY a JSON object with two fields: \"subject\" and \"body\". "
                    "Do not include markdown fences."
                ),
            },
            {
                "role": "user",
                "content": f"Lead information:\n{lead_info}\n\n{('Context: ' + context + chr(10)) if context else ''}Generate an outreach email:",
            },
        ],
        max_tokens=1024,
    )

    text = response.choices[0].message.content or '{"subject": "", "body": ""}'
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return {"subject": f"Introduction to {lead_name}", "body": text}
