from typing import Optional, List
from pydantic import BaseModel
from datetime import datetime


class LeadSearchOut(BaseModel):
    id: int
    user_id: int
    query: str
    status: str
    tinyfish_run_id: Optional[str]
    leads_found: int
    error_message: Optional[str]
    created_at: datetime
    updated_at: Optional[datetime]

    model_config = {"from_attributes": True}


class LeadOut(BaseModel):
    id: int
    user_id: int
    search_id: Optional[int]
    name: Optional[str]
    email: Optional[str]
    company: Optional[str]
    job_title: Optional[str]
    website: Optional[str]
    phone: Optional[str]
    source_url: Optional[str]
    outreach_subject: Optional[str]
    outreach_email: Optional[str]
    outreach_status: str
    created_at: datetime
    updated_at: Optional[datetime]

    model_config = {"from_attributes": True}


class StartSearchRequest(BaseModel):
    query: str


class UpdateOutreachEmailRequest(BaseModel):
    outreach_subject: str
    outreach_email: str


class LeadSearchWithLeads(LeadSearchOut):
    leads: List[LeadOut] = []
