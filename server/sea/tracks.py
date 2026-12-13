"""Ціль (трек) і моделі її руху."""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import Optional

from . import geo

Point = geo.Point


class Behavior:
    """Модель руху. step() змінює курс і швидкість цілі; позицію рухає симулятор."""

    def step(self, tr: "Track", dt: float, rng: random.Random) -> None:  # pragma: no cover - інтерфейс
        pass


@dataclass
class Static(Behavior):
    def step(self, tr: "Track", dt: float, rng: random.Random) -> None:
        tr.kn = 0.0


@dataclass
class Straight(Behavior):
    """Прямий хід заданим курсом; ціль прибирається, коли вийде за межі району."""

    def step(self, tr: "Track", dt: float, rng: random.Random) -> None:
        pass


@dataclass
class Goto(Behavior):
    """Рух до точки. Після прибуття: 'remove' — прибрати, 'stop' — зупинитися, або інша модель."""

    dst: Point
    arrive_km: float = 0.4
    then: object = "remove"
    wobble_deg: float = 2.0

    def step(self, tr: "Track", dt: float, rng: random.Random) -> None:
        if geo.dist((tr.x, tr.y), self.dst) <= self.arrive_km:
            tr.arrived = True
            if self.then == "remove":
                tr.remove_reason = "arrived"
            elif self.then == "stop":
                tr.behavior = Static()
                tr.kn = 0.0
            elif isinstance(self.then, Behavior):
                tr.behavior = self.then
            return
        tr.hdg = (geo.heading_to((tr.x, tr.y), self.dst) + rng.uniform(-self.wobble_deg, self.wobble_deg)) % 360


@dataclass
class Loiter(Behavior):
    """Барражування (рибалки, катер у зоні, біошум): повільні зміни курсу в межах кола."""

    center: Point
    radius_km: float
    turn_every_s: float = 60.0
    _next: float = 0.0

    def step(self, tr: "Track", dt: float, rng: random.Random) -> None:
        self._next -= dt
        if geo.dist((tr.x, tr.y), self.center) > self.radius_km:
            tr.hdg = geo.heading_to((tr.x, tr.y), self.center)
            self._next = self.turn_every_s
        elif self._next <= 0:
            tr.hdg = (tr.hdg + rng.uniform(-70, 70)) % 360
            self._next = self.turn_every_s * rng.uniform(0.6, 1.4)


@dataclass
class Patrol(Behavior):
    """Патрулювання по колу точок."""

    waypoints: list[Point]
    i: int = 0

    def step(self, tr: "Track", dt: float, rng: random.Random) -> None:
        wp = self.waypoints[self.i]
        if geo.dist((tr.x, tr.y), wp) < 0.5:
            self.i = (self.i + 1) % len(self.waypoints)
            wp = self.waypoints[self.i]
        tr.hdg = geo.heading_to((tr.x, tr.y), wp)


@dataclass
class Fleeting(Behavior):
    """Коротка відмітка (мала ціль або хибна ціль від хвиль): зникає через lifetime секунд."""

    lifetime_s: float
    age: float = 0.0

    def step(self, tr: "Track", dt: float, rng: random.Random) -> None:
        self.age += dt
        if self.age >= self.lifetime_s:
            tr.remove_reason = "faded"


@dataclass
class Track:
    id: str
    layer: str  # 'surface' | 'subsurface'
    aff: str  # friend | hostile | neutral | unknown
    kind: str
    x: float
    y: float
    hdg: float
    kn: float
    behavior: Behavior
    first_seen: float  # секунди часу даних від старту
    ais: Optional[bool] = None
    sensor: str = "radar"  # radar | sonar_passive | sonar_active
    depth_m: Optional[tuple[float, float]] = None
    span_km: Optional[tuple[float, float]] = None  # невизначеність дальності для пасивної ГАС (−, +)
    group: Optional[str] = None
    seed: int = 0
    remove_reason: Optional[str] = None
    arrived: bool = False
    flags: set[str] = field(default_factory=set)

    @property
    def pos(self) -> Point:
        return (self.x, self.y)

    def move(self, dt: float) -> None:
        """Зрушити ціль за dt секунд. На суходіл ціль не заходить: розвертається."""
        if self.kn <= 0:
            return
        vx, vy = geo.velocity_km_s(self.hdg, self.kn)
        nx, ny = self.x + vx * dt, self.y + vy * dt
        if geo.on_land((nx, ny)):
            if isinstance(self.behavior, Goto) and geo.dist((nx, ny), self.behavior.dst) <= self.behavior.arrive_km + 0.3:
                self.x, self.y = nx, ny  # підхід до причалу біля берега
                return
            self.hdg = (self.hdg + 180) % 360
            return
        self.x, self.y = nx, ny

    @property
    def range_km(self) -> float:
        return math.hypot(self.x, self.y)

    @property
    def bearing(self) -> float:
        return geo.bearing_deg(self.x, self.y)
