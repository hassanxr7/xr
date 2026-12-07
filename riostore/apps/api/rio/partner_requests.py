"""Partner and country-agent applications: public form, staff inbox, branded email replies."""
import html
import smtplib
import ssl
from datetime import datetime
from email.message import EmailMessage
from email.utils import formataddr, make_msgid
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from .config import get_settings
from .db import Base, get_db
from .models import Staff
from .security import audit, rate_limit, require_role


class PartnerApplication(Base):
    __tablename__ = "partner_applications"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))  # partner | agent | wholesale
    company: Mapped[str] = mapped_column(String(160))
    contact_name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(190))
    phone: Mapped[str] = mapped_column(String(40), default="")
    country: Mapped[str] = mapped_column(String(80))
    city: Mapped[str] = mapped_column(String(80), default="")
    website: Mapped[str] = mapped_column(String(200), default="")
    message: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="new")  # new | replied | approved | declined
    lang: Mapped[str] = mapped_column(String(2), default="en")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class PartnerMessage(Base):
    __tablename__ = "partner_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    application_id: Mapped[int] = mapped_column(Integer, ForeignKey("partner_applications.id", ondelete="CASCADE"), index=True)
    staff_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("staff.id", ondelete="SET NULL"))
    staff_name: Mapped[str] = mapped_column(String(120), default="")
    subject: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    sent: Mapped[bool] = mapped_column(Boolean, default=False)
    error: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


# ---------------------------------------------------------------------------
# Email
# ---------------------------------------------------------------------------
def mail_ready() -> bool:
    s = get_settings()
    return bool(s.smtp_host and s.smtp_user and s.smtp_password)


def render_email(heading: str, body_text: str, footer_note: str = "") -> str:
    """Official Rio Store email layout. Body text is plain text; it is escaped here."""
    s = get_settings()
    site = s.site_url.rstrip("/")
    paras = "".join(
        f'<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#22262b">{html.escape(p).replace(chr(10), "<br>")}</p>'
        for p in body_text.strip().split("\n\n") if p.strip()
    )
    note = f'<p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#7a7f84">{html.escape(footer_note)}</p>' if footer_note else ""
    return f"""<!doctype html><html><body style="margin:0;padding:0;background:#eeeff1">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eeeff1;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;font-family:Helvetica,Arial,sans-serif">
<tr><td style="background:#0b0c0e;padding:26px 32px"><span style="font-size:30px;font-weight:800;letter-spacing:-1px;color:#ffffff">rio</span><span style="font-size:30px;font-weight:800;color:#2f5bff">.</span>
<span style="float:right;margin-top:12px;font-size:11px;letter-spacing:3px;color:#aeb3b9">PARTNERS</span></td></tr>
<tr><td style="padding:34px 32px 10px"><h1 style="margin:0 0 20px;font-size:22px;line-height:1.25;letter-spacing:-.3px;color:#0b0c0e">{html.escape(heading)}</h1>{paras}</td></tr>
<tr><td style="padding:0 32px 30px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-top:2px solid #0b0c0e;padding-top:14px;font-size:13px;line-height:1.6;color:#22262b">
<strong>Rio Store Partnerships</strong><br><a href="mailto:{html.escape(s.smtp_from or s.smtp_user)}" style="color:#2f5bff;text-decoration:none">{html.escape(s.smtp_from or s.smtp_user)}</a>
&nbsp;·&nbsp;<a href="{site}" style="color:#2f5bff;text-decoration:none">{html.escape(site.replace("https://", ""))}</a></td></tr></table>{note}</td></tr>
<tr><td style="background:#f5f6f7;padding:18px 32px;font-size:11px;line-height:1.6;color:#7a7f84">Rio Store · Clothing and everyday goods, delivered across East Africa.<br>
This message was sent by the Rio Store partnerships team about a request made on {html.escape(site.replace("https://", ""))}/partners.</td></tr>
</table></td></tr></table></body></html>"""


def send_mail(to: str, subject: str, heading: str, body_text: str, reply_to: str = "", footer_note: str = "") -> tuple[bool, str]:
    s = get_settings()
    if not mail_ready():
        return False, "mail_not_configured"
    sender = s.smtp_from or s.smtp_user
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = formataddr(("Rio Store Partnerships", sender))
    msg["To"] = to
    msg["Message-ID"] = make_msgid(domain=sender.split("@")[-1])
    if reply_to:
        msg["Reply-To"] = reply_to
    msg.set_content(f"{heading}\n\n{body_text.strip()}\n\n--\nRio Store Partnerships\n{sender}\n{s.site_url}")
    msg.add_alternative(render_email(heading, body_text, footer_note), subtype="html")
    try:
        ctx = ssl.create_default_context()
        if s.smtp_port == 465:
            with smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, timeout=20, context=ctx) as smtp:
                smtp.login(s.smtp_user, s.smtp_password)
                smtp.send_message(msg)
        else:
            with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=20) as smtp:
                smtp.starttls(context=ctx)
                smtp.login(s.smtp_user, s.smtp_password)
                smtp.send_message(msg)
        return True, ""
    except Exception as e:  # network or auth problem: report it, never crash the request
        return False, f"{type(e).__name__}: {e}"[:300]


KIND_LABEL = {"partner": "Company partner", "agent": "Country agent", "wholesale": "Wholesale buyer"}


def _notify(app_id: int, data: dict) -> None:
    s = get_settings()
    inbox = s.partners_inbox or s.smtp_from or s.smtp_user
    lines = "\n".join(f"{k}: {v}" for k, v in [
        ("Type", KIND_LABEL.get(data["kind"], data["kind"])), ("Company", data["company"]), ("Contact", data["contact_name"]),
        ("Email", data["email"]), ("Phone", data["phone"]), ("Country", data["country"]), ("City", data["city"]), ("Website", data["website"]),
    ] if v)
    if inbox:
        send_mail(inbox, f"New partner request #{app_id}: {data['company']} ({data['country']})", "New partner request",
                  f"{lines}\n\nMessage:\n{data['message'] or '-'}\n\nAnswer it from the dashboard: Partner requests.", reply_to=data["email"])
    if data["lang"] == "so":
        send_mail(data["email"], "Codsigaaga waan helnay · Rio Store", f"Mahadsanid, {data['contact_name']}",
                  f"Waxaan helnay codsigaaga iskaashiga ee {data['company']}. Kooxdayada iskaashiga ayaa eegi doonta, waxayna kuugu soo jawaabi doonaan emailkan.\n\nLambarka codsigaaga: #{app_id}",
                  footer_note="Haddii aadan adigu codsigan dirin, fadlan iska dhaaf emailkan.")
    else:
        send_mail(data["email"], "We received your request · Rio Store", f"Thank you, {data['contact_name']}",
                  f"We have received the partnership request for {data['company']}. Our partnerships team will review it and reply to this email address.\n\nYour request number: #{app_id}",
                  footer_note="If you did not send this request, please ignore this email.")


# ---------------------------------------------------------------------------
# Public form
# ---------------------------------------------------------------------------
public = APIRouter(prefix="/api/partners")


class ApplyIn(BaseModel):
    kind: Literal["partner", "agent", "wholesale"]
    company: str = Field(min_length=2, max_length=160)
    contact_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field("", max_length=40)
    country: str = Field(min_length=2, max_length=80)
    city: str = Field("", max_length=80)
    website: str = Field("", max_length=200)
    message: str = Field("", max_length=4000)
    lang: Literal["so", "en"] = "en"
    hp: str = Field("", max_length=200)  # honeypot: real people leave it empty


@public.post("/apply")
def apply(data: ApplyIn, request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    rate_limit(request, "partner_apply", 5, 3600)
    if data.hp:
        return {"ok": True, "id": 0}
    d = data.model_dump(exclude={"hp"})
    d["email"] = str(data.email).lower()
    row = PartnerApplication(**d)
    db.add(row)
    db.commit()
    tasks.add_task(_notify, row.id, d)
    return {"ok": True, "id": row.id}


# ---------------------------------------------------------------------------
# Staff inbox
# ---------------------------------------------------------------------------
admin = APIRouter(prefix="/api/admin/partner-requests")
manager = require_role("manager")


def _row(a: PartnerApplication) -> dict:
    return {"id": a.id, "kind": a.kind, "company": a.company, "contact_name": a.contact_name, "email": a.email, "phone": a.phone,
            "country": a.country, "city": a.city, "website": a.website, "message": a.message, "status": a.status, "lang": a.lang,
            "created_at": a.created_at.isoformat()}


@admin.get("")
def list_applications(staff: Staff = Depends(manager), db: Session = Depends(get_db), status: str | None = None):
    stmt = select(PartnerApplication).order_by(PartnerApplication.id.desc()).limit(300)
    if status:
        stmt = stmt.where(PartnerApplication.status == status)
    new = db.scalar(select(func.count(PartnerApplication.id)).where(PartnerApplication.status == "new")) or 0
    s = get_settings()
    return {"items": [_row(a) for a in db.scalars(stmt)], "new": new, "mail_ready": mail_ready(), "from": s.smtp_from or s.smtp_user}


@admin.get("/{app_id}")
def get_application(app_id: int, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    a = db.get(PartnerApplication, app_id)
    if a is None:
        raise HTTPException(404, "not_found")
    msgs = db.scalars(select(PartnerMessage).where(PartnerMessage.application_id == app_id).order_by(PartnerMessage.id)).all()
    return {**_row(a), "messages": [{"id": m.id, "staff": m.staff_name, "subject": m.subject, "body": m.body, "sent": m.sent,
                                     "error": m.error, "created_at": m.created_at.isoformat()} for m in msgs]}


class StatusIn(BaseModel):
    status: Literal["new", "replied", "approved", "declined"]


@admin.put("/{app_id}")
def set_status(app_id: int, data: StatusIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    a = db.get(PartnerApplication, app_id)
    if a is None:
        raise HTTPException(404, "not_found")
    a.status = data.status
    audit(db, request, staff, "partner_status", f"#{app_id} {data.status}")
    db.commit()
    return _row(a)


class ReplyIn(BaseModel):
    subject: str = Field(min_length=2, max_length=200)
    body: str = Field(min_length=2, max_length=8000)
    status: Literal["replied", "approved", "declined"] = "replied"


@admin.post("/{app_id}/reply")
def reply(app_id: int, data: ReplyIn, request: Request, staff: Staff = Depends(manager), db: Session = Depends(get_db)):
    a = db.get(PartnerApplication, app_id)
    if a is None:
        raise HTTPException(404, "not_found")
    ok, err = send_mail(a.email, data.subject, data.subject, data.body, footer_note=f"Request #{a.id} · {a.company}")
    db.add(PartnerMessage(application_id=a.id, staff_id=staff.id, staff_name=staff.name, subject=data.subject, body=data.body, sent=ok, error=err))
    if ok:
        a.status = data.status
    audit(db, request, staff, "partner_reply", f"#{app_id} sent={ok}")
    db.commit()
    return {"sent": ok, "error": err, "status": a.status}
