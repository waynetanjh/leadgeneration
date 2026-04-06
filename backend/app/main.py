from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import engine, Base
from app.api import auth, emails, leads

settings = get_settings()

app = FastAPI(title="EmailMCP", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create tables on startup (use Alembic for production)
Base.metadata.create_all(bind=engine)

app.include_router(auth.router)
app.include_router(emails.router)
app.include_router(leads.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
