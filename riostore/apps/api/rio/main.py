"""Rio Store API — FastAPI application."""
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .config import get_settings
from .db import session_factory
from .routers import account, admin, shop

app = FastAPI(title="Rio Store API", version="1.0.0",
              docs_url="/api/docs" if get_settings().environment != "production" else None,
              openapi_url="/api/openapi.json" if get_settings().environment != "production" else None)

# Requests that change data must carry this header. Browsers never add it to cross-site
# form posts, so a page on another site cannot act with a customer's or staff member's cookies.
_NO_HEADER_NEEDED = {"/api/payments/stripe/webhook"}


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

from . import partners as _partners  # noqa: E402

app.include_router(_partners.public)
app.include_router(_partners.admin)

from . import waafi as _waafi  # noqa: E402

app.include_router(_waafi.router)

from . import studio as _studio  # noqa: E402

app.include_router(_studio.admin)
app.include_router(_studio.public)

from . import phone_auth as _phone_auth  # noqa: E402

app.include_router(_phone_auth.router)

from . import admin_customers as _admin_customers  # noqa: E402

app.include_router(_admin_customers.router)
