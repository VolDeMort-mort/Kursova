"""FastAPI-застосунок із WebSocket-потоком даних для карти радара.

Запуск з кореня репозиторію:

    uvicorn server.main:app --reload

Поки що сервер лише програє shared/mock/moving.json (один кадр на секунду, по колу), щоб
фронтенд можна було перевірити з VITE_FEED=ws. Формат повідомлень: shared/schema/messages.schema.json.

Клієнт -> сервер: {"type": "pause"} / {"type": "resume"}.

Новий UI (морська обстановка, Одеса) бере живі дані з /ws/sea — генератор у server/sea,
контракт у server/sea/README.md і shared/schema/sea.schema.json.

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

from server.sea import geo as sea_geo
from server.sea.simulator import SeaSimulator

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


# --- Морська обстановка (Одеса) для нового UI -----------------------------------------------

SEA_TICK_S = 1.0
SEA_MAX_SPEED = 60.0


def _clamp_speed(value: Any) -> float:
    try:
        return min(SEA_MAX_SPEED, max(0.1, float(value)))
    except (TypeError, ValueError):
        return 1.0


@app.get("/sea/zones")
async def sea_zones() -> dict[str, Any]:
    """Зони району (GeoJSON): зона обмеження, порт, підхідний канал, РЛС, донна антена ГАС."""
    return sea_geo.zones_geojson()


@app.websocket("/ws/sea")
async def ws_sea(ws: WebSocket) -> None:
    """Жива морська обстановка: щосекунди нові положення цілей, події, водоспад ГАС і сигнал вибраної цілі.

    Параметри: ?seed=7 (сценарій) &speed=1 (скільки секунд даних за секунду реального часу).
    Клієнт -> сервер: pause / resume / {"type": "speed", "value": 10} / {"type": "select", "id": "U-40" | null}.
    """
    await ws.accept()
    try:
        seed = int(ws.query_params.get("seed", 7))
    except ValueError:
        seed = 7
    sim = SeaSimulator(seed=seed, speed=_clamp_speed(ws.query_params.get("speed", 1)))
    outbox: asyncio.Queue[list[Message]] = asyncio.Queue()
    state = {"paused": False, "closed": False}

    async def send_all(msgs: list[Message]) -> None:
        for msg in msgs:
            await ws.send_json(msg)

    async def read_commands() -> None:
        try:
            while True:
                data = await ws.receive_json()
                if not isinstance(data, dict):
                    continue
                kind = data.get("type")
                if kind in ("pause", "resume"):
                    state["paused"] = kind == "pause"
                    await outbox.put([sim.status(state["paused"])])
                elif kind == "speed":
                    sim.speed = _clamp_speed(data.get("value"))
                    await outbox.put([sim.status(state["paused"])])
                elif kind == "select":
                    await outbox.put(sim.select(data.get("id")))
        except (WebSocketDisconnect, RuntimeError, ValueError):
            pass
        finally:
            state["closed"] = True
            await outbox.put([])  # розбудити цикл відправлення

    await send_all([sim.hello(), sim.snapshot(), sim.btr_history(), sim.status(False)])
    reader = asyncio.create_task(read_commands())
    loop = asyncio.get_running_loop()
    next_tick = loop.time() + SEA_TICK_S
    try:
        while not state["closed"]:
            try:
                msgs = await asyncio.wait_for(outbox.get(), max(0.0, next_tick - loop.time()))
                await send_all(msgs)
                continue
            except asyncio.TimeoutError:
                pass
            now = loop.time()
            next_tick = max(next_tick + SEA_TICK_S, now)  # після паузи не наздоганяємо пропущене
            if not state["paused"]:
                await send_all(sim.step(SEA_TICK_S))
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        reader.cancel()
        log.info("sea client disconnected")
