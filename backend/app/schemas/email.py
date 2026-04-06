from typing import Optional, List
from pydantic import BaseModel
from datetime import datetime


class EmailOut(BaseModel):
    id: int
    gmail_id: str
    thread_id: Optional[str]
    subject: Optional[str]
    sender: Optional[str]
    snippet: Optional[str]
    body: Optional[str]
    draft_response: Optional[str]
    status: str
    received_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class GenerateResponseRequest(BaseModel):
    email_id: int


class UpdateDraftRequest(BaseModel):
    draft_response: str


class SendEmailRequest(BaseModel):
    email_id: int
