"""Pushes chat events to connected browsers.

The API runs several processes. Each one LISTENs on the Postgres channel `rio_chat` and forwards every
event to the WebSockets connected to it: customers get their own conversation, staff get everything.
"""
import asyncio
import json
import logging
from collections import defaultdict

from fastapi import WebSocket

from .config import get_settings

log = logging.getLogger("rio.realtime")


class Hub:
    def __init__(self) -> None:
        self.customers: dict[int, set[WebSocket]] = defaultdict(set)
        self.staff: set[WebSocket] = set()
        self._task: asyncio.Task | None = None

    def start(self) -> None:
        if self._task is None:
            self._task = asyncio.create_task(self._listen())

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except (asyncio.CancelledError, Exception):
                pass
            self._task = None

    async def _listen(self) -> None:
        import psycopg

        url = get_settings().database_url.replace("postgresql+psycopg://", "postgresql://")
        while True:
            try:
                async with await psycopg.AsyncConnection.connect(url, autocommit=True) as conn:
                    await conn.execute("LISTEN rio_chat")
                    async for n in conn.notifies():
                        await self.dispatch(n.payload)
            except asyncio.CancelledError:
                raise
            except Exception as e:  # database restarting: try again shortly
                log.warning("chat listener: %s", e)
                await asyncio.sleep(3)

    async def dispatch(self, payload: str) -> None:
        try:
            event = json.loads(payload)
        except ValueError:
            return
        mine = list(self.customers.get(event.get("c"), ()))
        if event.get("staff_only"):
            targets = list(self.staff)
        elif event.get("t") == "typing":  # only the other side needs to see someone typing
            targets = mine if event.get("who") == "staff" else list(self.staff)
        else:
            targets = list(self.staff) + mine
        for ws in targets:
            try:
                await ws.send_text(payload)
            except Exception:
                self.drop(ws)

    def drop(self, ws: WebSocket) -> None:
        self.staff.discard(ws)
        for peers in self.customers.values():
            peers.discard(ws)


hub = Hub()


def same_origin(ws: WebSocket) -> bool:
    """Browsers always send Origin on WebSockets; refuse other sites so they can't open a chat with someone's cookies."""
    from urllib.parse import urlparse

    origin = ws.headers.get("origin")
    if not origin:
        return False
    host = urlparse(origin).netloc
    allowed = {ws.headers.get("host", ""), urlparse(get_settings().site_url).netloc}
    return host in allowed
