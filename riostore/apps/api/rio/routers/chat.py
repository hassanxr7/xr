"""Live chat for customers (website widget), its WebSocket, and the WhatsApp webhook."""
import json
import time

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import chat, store_settings, whatsapp
from ..db import get_db, session_factory
from ..models import Conversation, User
from ..realtime import hub, same_origin
from ..security import optional_user, rate_limit

router = APIRouter(prefix="/api")


class StartIn(BaseModel):
    name: str = Field("", max_length=120)
    phone: str = Field("", max_length=40)
    page: str = Field("", max_length=300)


class TokenIn(BaseModel):
    token: str = Field(min_length=20, max_length=64)


class SendIn(TokenIn):
    body: str = Field(min_length=1, max_length=chat.MAX_BODY)


def _conv(db: Session, token: str) -> Conversation:
    c = db.scalar(select(Conversation).where(Conversation.token == token, Conversation.channel == "web"))
    if c is None:
        raise HTTPException(404, "not_found")
    return c


def _out(db: Session, c: Conversation, after: int = 0) -> dict:
    conf = store_settings.all_settings(db)
    return {"token": c.token, "conversation": chat.conversation_json(c), "messages": chat.messages(db, c, after, customer=True),
            "assistant": chat.ai_available(db), "whatsapp": conf.get("store_whatsapp", "")}


@router.post("/chat/start")
def start(data: StartIn, request: Request, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    rate_limit(request, "chat_start", 10, 3600)
    return _out(db, chat.start(db, user, data.name.strip(), data.phone.strip(), data.page))


@router.get("/chat")
def read(token: str, after: int = 0, db: Session = Depends(get_db)):
    return _out(db, _conv(db, token), after)


@router.post("/chat/messages")
def send(data: SendIn, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    rate_limit(request, "chat_send", 40, 60)
    rate_limit(request, f"chat_send:{data.token[:16]}", 15, 60)
    c = _conv(db, data.token)
    m = chat.post(db, c, "customer", data.body)
    if c.ai_on and c.status == "open":
        background.add_task(chat.ai_reply, c.id)
    return chat.message_json(m)


@router.post("/chat/read")
def mark_read(data: TokenIn, db: Session = Depends(get_db)):
    c = _conv(db, data.token)
    c.customer_unread = 0
    db.commit()
    return {"ok": True}


def _typing(cid: int, who: str) -> None:
    with session_factory()() as db:
        chat.notify(db, {"t": "typing", "c": cid, "who": who})
        db.commit()


def _conv_id(token: str) -> int | None:
    with session_factory()() as db:
        return db.scalar(select(Conversation.id).where(Conversation.token == token, Conversation.channel == "web"))


@router.websocket("/chat/ws")
async def customer_socket(ws: WebSocket, token: str = ""):
    cid = await run_in_threadpool(_conv_id, token) if same_origin(ws) and 20 <= len(token) <= 64 else None
    if cid is None:
        await ws.close(code=4403)
        return
    await ws.accept()
    hub.customers[cid].add(ws)
    last = 0.0
    try:
        while True:
            msg = await ws.receive_text()
            if msg == '{"t":"typing"}' and time.monotonic() - last > 2.5:
                last = time.monotonic()
                await run_in_threadpool(_typing, cid, "customer")
    except WebSocketDisconnect:
        pass
    finally:
        hub.drop(ws)


# ---------------------------------------------------------------------------
# WhatsApp Cloud API webhook (set it up in Meta: WhatsApp → Configuration)
# ---------------------------------------------------------------------------
@router.get("/whatsapp/webhook")
def whatsapp_verify(request: Request, db: Session = Depends(get_db)):
    q = request.query_params
    expected = store_settings.get(db, "whatsapp_verify_token")
    if q.get("hub.mode") == "subscribe" and expected and q.get("hub.verify_token") == expected:
        return PlainTextResponse(q.get("hub.challenge", ""))
    raise HTTPException(403, "bad_verify_token")


@router.post("/whatsapp/webhook")
async def whatsapp_incoming(request: Request, background: BackgroundTasks):
    body = await request.body()

    def handle() -> list[int]:
        with session_factory()() as db:
            conf = store_settings.all_settings(db)
            if not whatsapp.configured(conf):
                raise HTTPException(404, "whatsapp_off")
            if not whatsapp.valid_signature(body, request.headers.get("x-hub-signature-256", ""), conf.get("whatsapp_app_secret", "")):
                raise HTTPException(401, "bad_signature")
            try:
                payload = json.loads(body)
            except ValueError:
                raise HTTPException(400, "bad_json")
            answer = []
            for item in whatsapp.incoming(payload):
                c = db.scalar(select(Conversation).where(Conversation.channel == "whatsapp", Conversation.wa_id == item["wa_id"])
                              .order_by(Conversation.last_at.desc()).limit(1))
                if c is None:
                    c = chat.start(db, None, item["name"], "+" + item["wa_id"], "", "whatsapp", item["wa_id"])
                elif not c.name and item["name"]:
                    c.name = item["name"]
                chat.post(db, c, "customer", item["body"])
                if c.ai_on and c.status == "open":
                    answer.append(c.id)
            return answer

    for cid in dict.fromkeys(await run_in_threadpool(handle)):
        background.add_task(chat.ai_reply, cid)
    return {"ok": True}
