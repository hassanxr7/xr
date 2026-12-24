"""Rio Store API — FastAPI application."""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .config import get_settings
from .db import session_factory
from .realtime import hub
from . import admin_customers, partner_requests, phone_auth, photo_ai, waafi
from .routers import feeds, paylogos, scanner
from .routers import account, admin, admin_chat, chat, fitapi, marketing, partner, pos, reports, shop, sms, studio, till


@asynccontextmanager
async def lifespan(_: FastAPI):
    hub.start()  # live chat: forward database notifications to connected browsers
    yield
    await hub.stop()


app = FastAPI(title="Rio Store API", version="1.0.0", lifespan=lifespan,
              docs_url="/api/docs" if get_settings().environment != "production" else None,
              openapi_url="/api/openapi.json" if get_settings().environment != "production" else None)

# Requests that change data must carry this header. Browsers never add it to cross-site
# form posts, so a page on another site cannot act with a customer's or staff member's cookies.
_NO_HEADER_NEEDED = {"/api/payments/stripe/webhook", "/api/whatsapp/webhook", "/api/payments/telerivet/webhook"}


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method in ("POST", "PUT", "PATCH", "DELETE") and request.url.path not in _NO_HEADER_NEEDED:
        if request.headers.get("x-rio") != "1":
            return JSONResponse({"detail": "missing_header"}, status_code=403)
    response = await call_next(request)
    response.headers.setdefault("Cache-Control", "no-store")
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/api/health")
def health():
    with session_factory()() as db:
        db.execute(text("SELECT 1"))
    return {"ok": True}


if get_settings().environment != "production":
    # In production Caddy serves /media straight from disk; this is only for local development.
    import os

    from fastapi.staticfiles import StaticFiles

    os.makedirs(get_settings().media_dir, exist_ok=True)
    app.mount("/media", StaticFiles(directory=get_settings().media_dir), name="media")

app.include_router(shop.router)
app.include_router(account.router)
app.include_router(admin.router)
app.include_router(partner.router)
app.include_router(fitapi.router)
app.include_router(chat.router)
app.include_router(admin_chat.router)
app.include_router(till.router)
app.include_router(pos.router)
app.include_router(sms.router)
app.include_router(reports.router)
app.include_router(studio.router)
app.include_router(marketing.router)
app.include_router(partner_requests.public)
app.include_router(partner_requests.admin)
app.include_router(waafi.router)
app.include_router(photo_ai.admin)
app.include_router(photo_ai.public)
app.include_router(phone_auth.router)
app.include_router(admin_customers.router)
app.include_router(paylogos.router)
app.include_router(feeds.router)
app.include_router(scanner.admin)
app.include_router(scanner.public)
app.include_router(scanner.labels_public)
