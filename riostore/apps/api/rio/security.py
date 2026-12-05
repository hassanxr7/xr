"""Passwords, login sessions, rate limits and the request guards used by every router."""
import hashlib
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import AuditLog, AuthSession, Staff, User

USER_COOKIE = "rio_s"
STAFF_COOKIE = "rio_staff"
ROLE_LEVEL = {"cashier": 1, "manager": 2, "admin": 3}

_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(hashed: str, password: str) -> bool:
    try:
        return _hasher.verify(hashed, password)
    except (VerificationError, InvalidHashError):
        return False


def sha256(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def client_ip(request: Request) -> str:
    # Caddy sets X-Forwarded-For; the API is only reachable through Caddy.
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()[:64]
    return request.client.host if request.client else ""


def now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------------------
# Rate limiting (per process; good enough to slow down password guessing)
# ---------------------------------------------------------------------------
_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(request: Request, bucket: str, limit: int, window: int) -> None:
    key = f"{bucket}:{client_ip(request)}"
    q = _hits[key]
    t = time.monotonic()
    while q and t - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "too_many_attempts")
    q.append(t)


# ---------------------------------------------------------------------------
# Sessions
# ---------------------------------------------------------------------------
def start_session(db: Session, response: Response, request: Request, kind: str, subject_id: int) -> None:
    s = get_settings()
    token = secrets.token_urlsafe(32)
    lifetime = timedelta(days=s.session_days) if kind == "user" else timedelta(hours=s.staff_session_hours)
    db.add(AuthSession(
        token_hash=sha256(token), kind=kind, subject_id=subject_id, expires_at=now() + lifetime,
        ip=client_ip(request), user_agent=request.headers.get("user-agent", "")[:255],
    ))
    db.execute(delete(AuthSession).where(AuthSession.expires_at < now()))
    db.commit()
    response.set_cookie(
        USER_COOKIE if kind == "user" else STAFF_COOKIE, token,
        max_age=int(lifetime.total_seconds()), httponly=True, secure=s.cookie_secure, samesite="lax", path="/",
    )


def end_session(db: Session, request: Request, response: Response, kind: str) -> None:
    name = USER_COOKIE if kind == "user" else STAFF_COOKIE
    token = request.cookies.get(name)
    if token:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == sha256(token)))
        db.commit()
    response.delete_cookie(name, path="/")


def _subject(db: Session, request: Request, kind: str) -> int | None:
    token = request.cookies.get(USER_COOKIE if kind == "user" else STAFF_COOKIE)
    if not token:
        return None
    sess = db.scalar(select(AuthSession).where(AuthSession.token_hash == sha256(token), AuthSession.kind == kind))
    if sess is None or sess.expires_at < now():
        return None
    return sess.subject_id


def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    uid = _subject(db, request, "user")
    if uid is None:
        return None
    user = db.get(User, uid)
    return user if user and user.is_active else None


def require_user(user: User | None = Depends(optional_user)) -> User:
    if user is None:
        raise HTTPException(401, "login_required")
    return user


def require_staff(request: Request, db: Session = Depends(get_db)) -> Staff:
    sid = _subject(db, request, "staff")
    staff = db.get(Staff, sid) if sid is not None else None
    if staff is None or not staff.is_active:
        raise HTTPException(401, "staff_login_required")
    return staff


def require_role(role: str):
    def dep(staff: Staff = Depends(require_staff)) -> Staff:
        if ROLE_LEVEL.get(staff.role, 0) < ROLE_LEVEL[role]:
            raise HTTPException(403, "not_allowed")
        return staff
    return dep


def audit(db: Session, request: Request, staff: Staff | None, action: str, detail: str = "") -> None:
    db.add(AuditLog(staff_id=staff.id if staff else None, action=action, detail=detail[:1000], ip=client_ip(request)))
