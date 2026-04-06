from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from sqlalchemy.sql import func

from app.core.database import Base


class Email(Base):
    __tablename__ = "emails"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    gmail_id = Column(String(255), unique=True, index=True)
    thread_id = Column(String(255))
    subject = Column(String(500))
    sender = Column(String(255))
    snippet = Column(Text)
    body = Column(Text)
    draft_response = Column(Text)
    status = Column(String(50), default="pending")  # pending, drafted, approved, sent
    received_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
