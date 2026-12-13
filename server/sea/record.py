"""Записати потік генератора у JSON-файл: масив повідомлень у тому ж форматі, що й /ws/sea.

Приклад (з кореня репозиторію):

    python -m server.sea.record --seconds 300 --speed 10 --select U-40 --out shared/mock/odesa.json

Кожна секунда реального часу — один кадр: delta + події + рядки ГАС + сигнал вибраної цілі.
Повідомлення з однаковим `t` належать одному кадру (як у moving.json).
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

from .simulator import SeaSimulator


def record(seconds: int, speed: float, seed: int, select: str | None, start: datetime | None = None) -> list[dict]:
    sim = SeaSimulator(seed=seed, speed=speed, start=start)
    out = [sim.hello(), sim.snapshot(), sim.btr_history(), sim.status(False)]
    if select:
        out.extend(sim.select(select))
    for _ in range(seconds):
        out.extend(sim.step(1.0))
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description="Записати потік морської обстановки у JSON")
    ap.add_argument("--seconds", type=int, default=300, help="скільки секунд реального часу записати")
    ap.add_argument("--speed", type=float, default=1.0, help="секунд даних за секунду реального часу")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--select", default="U-40", help="ціль, для якої писати спектрограму (порожньо — жодна)")
    ap.add_argument("--start", default="2026-12-13T14:30:00Z", help="час даних на старті, UTC")
    ap.add_argument("--out", type=Path, default=Path("shared/mock/odesa.json"))
    args = ap.parse_args()
    start = datetime.fromisoformat(args.start.replace("Z", "+00:00")).astimezone(timezone.utc)
    msgs = record(args.seconds, args.speed, args.seed, args.select or None, start)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", encoding="utf-8") as f:
        f.write("[\n" + ",\n".join(json.dumps(m, ensure_ascii=False, separators=(",", ":")) for m in msgs) + "\n]\n")
    print(f"{len(msgs)} повідомлень → {args.out}")


if __name__ == "__main__":
    main()
