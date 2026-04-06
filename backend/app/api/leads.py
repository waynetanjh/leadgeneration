import logging
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db, SessionLocal
from app.models.user import User
from app.models.lead import LeadSearch, Lead
from app.schemas.lead import (
    LeadSearchOut,
    LeadOut,
    StartSearchRequest,
    UpdateOutreachEmailRequest,
    LeadSearchWithLeads,
)
from app.services.tinyfish import search_leads
from app.services.llm import generate_outreach_email
from app.services.gmail import send_new_email

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/leads", tags=["leads"])


def get_user(user_id: int, db: Session) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def _run_lead_search(search_id: int, query: str, user_id: int):
    """Background task: run TinyFish search and store results."""
    db = SessionLocal()
    try:
        lead_search = db.query(LeadSearch).filter(LeadSearch.id == search_id).first()
        if not lead_search:
            return

        try:
            result = search_leads(query)
        except Exception as e:
            logger.error("Lead search failed for search_id=%d: %s", search_id, e)
            lead_search.status = "failed"
            lead_search.error_message = str(e)[:500]
            db.commit()
            return

        lead_search.tinyfish_run_id = result.get("run_id")
        source_url = result.get("source_url", "")

        leads_data = result.get("leads", [])
        count = 0
        for lead_data in leads_data:
            lead = Lead(
                user_id=user_id,
                search_id=search_id,
                name=lead_data.get("name"),
                email=lead_data.get("email"),
                company=lead_data.get("company"),
                job_title=lead_data.get("job_title"),
                website=lead_data.get("website"),
                phone=lead_data.get("phone"),
                source_url=source_url,
                outreach_status="pending",
            )
            db.add(lead)
            count += 1

        lead_search.leads_found = count
        lead_search.status = "completed"
        db.commit()
        logger.info("Lead search completed: search_id=%d, leads_found=%d", search_id, count)
    except Exception as e:
        logger.error("Unexpected error in lead search background task: %s", e)
        try:
            lead_search = db.query(LeadSearch).filter(LeadSearch.id == search_id).first()
            if lead_search and lead_search.status == "searching":
                lead_search.status = "failed"
                lead_search.error_message = str(e)[:500]
                db.commit()
        except Exception:
            pass
    finally:
        db.close()


@router.post("/search", response_model=LeadSearchOut, status_code=202)
def start_search(
    user_id: int,
    req: StartSearchRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Start a new lead search via TinyFish."""
    get_user(user_id, db)

    lead_search = LeadSearch(
        user_id=user_id,
        query=req.query,
        status="searching",
    )
    db.add(lead_search)
    db.commit()
    db.refresh(lead_search)

    background_tasks.add_task(_run_lead_search, lead_search.id, req.query, user_id)

    return lead_search


@router.get("/searches", response_model=List[LeadSearchOut])
def list_searches(user_id: int, db: Session = Depends(get_db)):
    """List all lead searches for the user."""
    return (
        db.query(LeadSearch)
        .filter(LeadSearch.user_id == user_id)
        .order_by(LeadSearch.created_at.desc())
        .all()
    )


@router.get("/searches/{search_id}", response_model=LeadSearchWithLeads)
def get_search(search_id: int, db: Session = Depends(get_db)):
    """Get a lead search with its results."""
    lead_search = db.query(LeadSearch).filter(LeadSearch.id == search_id).first()
    if not lead_search:
        raise HTTPException(status_code=404, detail="Search not found")

    leads = (
        db.query(Lead)
        .filter(Lead.search_id == search_id)
        .order_by(Lead.created_at.desc())
        .all()
    )

    result = LeadSearchWithLeads.model_validate(lead_search)
    result.leads = [LeadOut.model_validate(l) for l in leads]
    return result


@router.get("/", response_model=List[LeadOut])
def list_leads(user_id: int, db: Session = Depends(get_db)):
    """List all leads for the user."""
    return (
        db.query(Lead)
        .filter(Lead.user_id == user_id)
        .order_by(Lead.created_at.desc())
        .all()
    )


@router.post("/{lead_id}/generate-email", response_model=LeadOut)
def generate_lead_email(lead_id: int, context: str = "", db: Session = Depends(get_db)):
    """Generate a personalized outreach email for a lead."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    result = generate_outreach_email(
        lead_name=lead.name or "there",
        lead_email=lead.email or "",
        lead_company=lead.company,
        lead_job_title=lead.job_title,
        lead_website=lead.website,
        context=context,
    )

    lead.outreach_subject = result.get("subject", "")
    lead.outreach_email = result.get("body", "")
    lead.outreach_status = "drafted"
    db.commit()
    db.refresh(lead)
    return lead


@router.put("/{lead_id}/outreach-email", response_model=LeadOut)
def update_outreach(lead_id: int, req: UpdateOutreachEmailRequest, db: Session = Depends(get_db)):
    """Update the outreach email draft."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    lead.outreach_subject = req.outreach_subject
    lead.outreach_email = req.outreach_email
    db.commit()
    db.refresh(lead)
    return lead


@router.post("/{lead_id}/send", response_model=LeadOut)
def send_outreach(lead_id: int, user_id: int, db: Session = Depends(get_db)):
    """Send the outreach email via Gmail."""
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    if not lead.outreach_email:
        raise HTTPException(status_code=400, detail="No outreach email to send")
    if not lead.email:
        raise HTTPException(status_code=400, detail="Lead has no email address")

    user = get_user(user_id, db)

    send_new_email(
        user=user,
        to=lead.email,
        subject=lead.outreach_subject or f"Introduction to {lead.name or 'you'}",
        body=lead.outreach_email,
    )

    lead.outreach_status = "sent"
    db.commit()
    db.refresh(lead)
    return lead
