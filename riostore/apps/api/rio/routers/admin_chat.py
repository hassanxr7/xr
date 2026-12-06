"""The staff inbox: every website and WhatsApp conversation, live."""
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from .. import chat, store_settings
from ..db import get_db, session_factory
from ..models import AuthSession, ChatMessage, Conversation, Order, Staff, User
from ..realtime import hub, same_origin
from ..security import STAFF_COOKIE, now, require_staff, sha256

router = APIRouter(prefix="/api/admin/chat")


def _get(db: Session, cid: int) -> Conversation:
    c = db.scalar(select(Conversation).where(Conversation.id == cid).options(selectinload(Conversation.staff)))
    if c is None:
        raise HTTPException(404, "not_found")
    return c


@router.get("/summary")
def summary(_: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    return chat.waiting_count(db)


@router.get("/conversations")
def conversations(status: Literal["needs", "open", "closed", "all"] = "open", q: str = Query("", max_length=80),
                  _: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    stmt = select(Conversation).options(selectinload(Conversation.staff))
    if status == "needs":
        stmt = stmt.where(or_(Conversation.status == "waiting", Conversation.staff_unread > 0), Conversation.status != "closed")
    elif status == "open":
        stmt = stmt.where(Conversation.status != "closed")
    elif status == "closed":
        stmt = stmt.where(Conversation.status == "closed")
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Conversation.name.ilike(like), Conversation.phone.ilike(like)))
    rows = db.scalars(stmt.order_by((Conversation.status == "waiting").desc(), Conversation.last_at.desc()).limit(100)).all()
    last = {m.conversation_id: m for m in db.scalars(
        select(ChatMessage).distinct(ChatMessage.conversation_id).where(ChatMessage.conversation_id.in_([c.id for c in rows]))
        .order_by(ChatMessage.conversation_id, ChatMessage.id.desc()))} if rows else {}
    ai = chat.ai_available(db)
    return [chat.conversation_json(c, admin=True) | {"ai_on": c.ai_on and ai,
        "preview": (last[c.id].body[:120] if c.id in last else ""), "preview_sender": last[c.id].sender if c.id in last else None,
    } for c in rows]


@router.get("/conversations/{cid}")
def conversation(cid: int, after: int = 0, _: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    c = _get(db, cid)
    customer = None
    if c.user_id:
        u = db.get(User, c.user_id)
        orders = db.scalars(select(Order).where(Order.user_id == c.user_id).order_by(Order.id.desc()).limit(5)).all()
        customer = {"name": u.name, "email": u.email, "phone": u.phone, "since": u.created_at.isoformat(),
                    "orders": [{"id": o.id, "number": o.number, "status": o.status, "total_cents": o.total_cents,
                                "at": o.created_at.isoformat()} for o in orders]}
    conf = store_settings.all_settings(db)
    quick = [line.strip() for line in conf.get("chat_quick_replies", "").splitlines() if line.strip()][:12]
    return {"conversation": chat.conversation_json(c, admin=True), "messages": chat.messages(db, c, after),
            "customer": customer, "quick": quick, "assistant": chat.ai_available(db)}


class ReplyIn(BaseModel):
    body: str = Field(min_length=1, max_length=chat.MAX_BODY)


@router.post("/conversations/{cid}/messages")
def reply(cid: int, data: ReplyIn, staff: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    c = _get(db, cid)
    m = chat.post(db, c, "staff", data.body, staff)
    db.refresh(m)
    return chat.message_json(m)


class ActionIn(BaseModel):
    action: Literal["assign", "unassign", "close", "reopen", "ai_on", "ai_off"]


@router.post("/conversations/{cid}/action")
def action(cid: int, data: ActionIn, staff: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    c = _get(db, cid)
    a = data.action
    if a == "assign":
        c.staff_id = staff.id
    elif a == "unassign":
        c.staff_id = None
    elif a == "close":
        c.status, c.staff_unread = "closed", 0
    elif a == "reopen":
        c.status = "open"
    elif a == "ai_on":
        if not chat.ai_available(db):
            raise HTTPException(409, "ai_not_set_up")
        c.ai_on, c.status = True, "open" if c.status != "closed" else c.status
    elif a == "ai_off":
        c.ai_on = False
    chat.changed(db, c)
    return chat.conversation_json(_get(db, cid), admin=True)


@router.post("/conversations/{cid}/read")
def read(cid: int, _: Staff = Depends(require_staff), db: Session = Depends(get_db)):
    c = _get(db, cid)
    c.staff_unread = 0
    db.commit()
    return {"ok": True}


def _staff_id(token: str | None) -> int | None:
    if not token:
        return None
    with session_factory()() as db:
        s = db.scalar(select(AuthSession).where(AuthSession.token_hash == sha256(token), AuthSession.kind == "staff"))
        if s is None or s.expires_at < now():
            return None
        st = db.get(Staff, s.subject_id)
        return st.id if st is not None and st.is_active else None


def _typing(cid: int) -> None:
    with session_factory()() as db:
        chat.notify(db, {"t": "typing", "c": cid, "who": "staff"})
        db.commit()


@router.websocket("/ws")
async def staff_socket(ws: WebSocket):
    sid = await run_in_threadpool(_staff_id, ws.cookies.get(STAFF_COOKIE)) if same_origin(ws) else None
    if sid is None:
        await ws.close(code=4403)
        return
    await ws.accept()
    hub.staff.add(ws)
    last: dict[int, float] = {}
    try:
        while True:
            msg = await ws.receive_json()
            cid = msg.get("c") if isinstance(msg, dict) and msg.get("t") == "typing" else None
            if isinstance(cid, int) and time.monotonic() - last.get(cid, 0) > 2.5:
                last[cid] = time.monotonic()
                await run_in_threadpool(_typing, cid)
    except (WebSocketDisconnect, ValueError):
        pass
    finally:
        hub.drop(ws)
