"""Staff can add a customer account by hand (phone already confirmed), e.g. for tests or shop customers."""
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import Staff, User
from .phone_auth import _find_user, norm
from .security import audit, hash_password, rate_limit, require_role

router = APIRouter(prefix="/api/admin")
manager = require_role("manager")


class NewCustomer(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=7, max_length=32)
    password: str = Field(min_length=8, max_length=200)
    email: EmailStr | None = None


@router.post("/customers")
def add_customer(data: NewCustomer, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    rate_limit(request, "admin_add_customer", 30, 600)
    p = norm(data.phone)
    if not p:
        raise HTTPException(422, "bad_phone")
    if _find_user(db, p) is not None:
        raise HTTPException(409, "phone_taken")
    email = str(data.email).lower() if data.email else None
    if email and db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "email_taken")
    u = User(name=data.name.strip(), phone=p, email=email, password_hash=hash_password(data.password), country="SO")
    u.phone_verified = True
    db.add(u)
    db.flush()
    audit(db, request, staff, "customer.create", f"{u.id} {p}")
    db.commit()
    return {"ok": True, "id": u.id, "phone": p}


@router.delete("/customers/{uid}")
def delete_customer(uid: int, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    """Remove a customer account. Their orders stay (unlinked) so sales history is kept."""
    u = db.get(User, uid)
    if u is None:
        raise HTTPException(404, "not_found")
    detail = f"{u.id} {u.name} {u.phone or ''} {u.email or ''}"
    from sqlalchemy import delete as _del
    db.expunge(u)
    db.execute(_del(User).where(User.id == uid))
    audit(db, request, staff, "customer.delete", detail)
    db.commit()
    return {"ok": True}
