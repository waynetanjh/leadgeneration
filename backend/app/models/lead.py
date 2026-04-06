from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from sqlalchemy.sql import func

from app.core.database import Base


class LeadSearch(Base):
    __tablename__ = "lead_searches"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    query = Column(Text, nullable=False)
    status = Column(String(50), default="searching")  # searching, completed, failed
    tinyfish_run_id = Column(String(255), nullable=True)
    leads_found = Column(Integer, default=0)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Lead(Base):
    __tablename__ = "leads"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    search_id = Column(Integer, ForeignKey("lead_searches.id"), nullable=True)
    name = Column(String(255), nullable=True)
    email = Column(String(255), nullable=True)
    company = Column(String(255), nullable=True)
    job_title = Column(String(255), nullable=True)
    website = Column(String(500), nullable=True)
    phone = Column(String(100), nullable=True)
    source_url = Column(String(1000), nullable=True)
    outreach_subject = Column(String(500), nullable=True)
    outreach_email = Column(Text, nullable=True)
    outreach_status = Column(String(50), default="pending")  # pending, drafted, sent
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
