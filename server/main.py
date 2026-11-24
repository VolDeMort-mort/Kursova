"""FastAPI-застосунок із WebSocket-потоком даних для карти радара.

Запуск з кореня репозиторію:

    uvicorn server.main:app --reload

Поки що сервер лише програє shared/mock/moving.json (один кадр на секунду, по колу), щоб
фронтенд можна було перевірити з VITE_FEED=ws. Формат повідомлень: shared/schema/messages.schema.json.

Клієнт -> сервер: {"type": "pause"} / {"type": "resume"}.

TODO: замінити програвання живими даними з server.simulator + server.events.
"""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect

log = logging.getLogger("radar.server")

ROOT = Path(__file__).resolve().parent.parent
MOCK_FILE = ROOT / "shared" / "mock" / "moving.json"
FRAME_INTERVAL_S = 1.0

Message = dict[str, Any]
Frame = list[Message]


def load_frames(path: Path) -> list[Frame]:
    """Групує записані повідомлення в кадри: послідовні повідомлення з однаковим `t`."""
    messages: list[Message] = json.loads(path.read_text(encoding="utf-8"))
    frames: list[Frame] = []
    last_t: str | None = None
    for msg in messages:
        if msg["t"] != last_t:
            frames.append([])
            last_t = msg["t"]
        frames[-1].append(msg)
    return frames


def _parse(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def _fmt(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def shift_message(msg: Message, offset: timedelta, loop: int) -> Message:
    """Зсуває повідомлення вперед у часі для n-го кола програвання (те саме правило, що у web FileFeed)."""
    if not offset:
        return msg
    out = dict(msg)
    out["t"] = _fmt(_parse(msg["t"]) + offset)
    key = {"snapshot": "objects", "delta": "upsert"}.get(msg["type"])
    if key:
        out[key] = [{**o, "first_seen": _fmt(_parse(o["first_seen"]) + offset)} for o in msg[key]]
    if msg["type"] == "event":
        out["id"] = f"{msg['id']}~{loop}"
    return out


FRAMES = load_frames(MOCK_FILE)
LOOP_SHIFT = _parse(FRAMES[-1][0]["t"]) - _parse(FRAMES[0][0]["t"]) + timedelta(seconds=1)

app = FastAPI(title="Radar map feed", version="0.1.0")


@app.get("/health")
async def health() -> dict[str, Any]:
    return {"status": "ok", "source": MOCK_FILE.relative_to(ROOT).as_posix(), "frames": len(FRAMES)}


@app.websocket("/ws")
async def ws_feed(ws: WebSocket) -> None:
    await ws.accept()
    running = asyncio.Event()
    running.set()
    closed = False

    async def read_commands() -> None:
        nonlocal closed
        try:
            while True:
                data = await ws.receive_json()
                kind = data.get("type") if isinstance(data, dict) else None
                if kind == "pause":
                    running.clear()
                elif kind == "resume":
                    running.set()
        except (WebSocketDisconnect, RuntimeError, ValueError):
            pass
        finally:
            closed = True
            running.set()  # розбудити відправника, щоб він міг завершитися

    reader = asyncio.create_task(read_commands())
    loop = 0
    try:
        while not closed:
            for frame in FRAMES:
                await running.wait()
                if closed:
                    break
                for msg in frame:
                    await ws.send_json(shift_message(msg, LOOP_SHIFT * loop, loop))
                await asyncio.sleep(FRAME_INTERVAL_S)
            loop += 1
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        reader.cancel()
        log.info("client disconnected")
