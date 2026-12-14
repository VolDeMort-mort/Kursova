"""Синтез сигналів для спектрограм. Сигнатури — ті самі, що в макеті UI.

Значення інтенсивності нормовані в [0, 1]; колірну шкалу обирає клієнт.
Шум детермінований і привʼязаний до номера відліку, тому потік безшовний:
кожен новий стовпчик чи рядок продовжує попередні, а не перемальовує їх.
"""

from __future__ import annotations

import math

# Доплерівська спектрограма надводної, повітряної чи наземної цілі: стовпчик = 0,1 с,
# швидкість відносно корпусу (мікродоплер: лопаті, гвинти, колеса).
DOPPLER_VMAX = 40.0  # м/с
DOPPLER_BINS = 40  # від +VMAX (індекс 0) до −VMAX (останній)
DOPPLER_COL_S = 0.1

# LOFAR підводного контакту: рядок = 2 с, частота від 0 до FMAX.
LOFAR_FMAX = 500.0  # Гц
LOFAR_BINS = 96
LOFAR_ROW_S = 2.0

# Водоспад пеленгів ГАС (BTR): сектор моря 0…200°.
BTR_AZ0 = 0.0
BTR_STEP = 5.0
BTR_BINS = 40
BTR_ROW_S = 5.0

# Яку доплерівську сигнатуру має тип цілі.
DOPPLER_SIGNATURE = {
    "warship": "ship", "cargo": "ship", "tanker": "ship",
    "boat": "boat", "patrol": "boat", "fishing": "boat",
    "usv": "usv",
    "small": "clutter",
    "fighter": "jet", "helicopter": "heli", "uav": "prop", "uav_recon": "prop",
    "sam": "wheels", "truck": "wheels", "apc": "wheels", "car": "wheels",
}
# Яку сигнатуру LOFAR має підводний контакт (і надводні судна як джерела шуму).
LOFAR_SIGNATURE = {
    "submarine": "sub", "uuv": "uuv", "bio": "bio", "mine": "silent",
}
# Гучність джерела для ГАС (0..1) і чи шум переривчастий.
SONAR_LEVEL = {
    "cargo": 0.95, "tanker": 0.85, "warship": 0.7, "boat": 0.55, "patrol": 0.5, "fishing": 0.4,
    "usv": 0.45, "small": 0.0, "submarine": 0.36, "uuv": 0.5, "bio": 0.62, "mine": 0.0,
}


def _noise(a: float, b: float, k: int) -> float:
    x = math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453
    return x - math.floor(x)


def _g(x: float, mu: float, s: float) -> float:
    return math.exp(-((x - mu) ** 2) / (2 * s * s))


def _r(v: float) -> float:
    return round(min(1.0, max(0.0, v)), 3)


def doppler_column(kind: str, t: int, seed: int = 0) -> list[float]:
    """Один стовпчик доплерівської спектрограми для відліку t (0,1 с)."""
    sig = DOPPLER_SIGNATURE.get(kind, "boat")
    w = 0.8 * math.sin(t / 15)
    out = []
    for j in range(DOPPLER_BINS):
        v = DOPPLER_VMAX - 2 * DOPPLER_VMAX * j / (DOPPLER_BINS - 1)
        n = 0
        def rnd() -> float:
            nonlocal n
            n += 1
            return _noise(t + seed * 1000.0, j, n)
        if sig == "ship":
            c = w + 2.5 * math.sin(t / 7)
            i = _g(v, c, 1.2) + 0.25 * _g(v, c, 3)
        elif sig == "boat":
            c = w + 5 * math.sin(t / 5)
            ph = t % 11
            i = _g(v, c, 1.6) + 0.2 * _g(v, c, 4) + (0.5 if ph == 0 else 0.2 if ph == 1 else 0) * (0.5 + 0.5 * _g(v, c, 20))
        elif sig == "usv":
            c = w + 3 * math.sin(t / 3)
            ph = t % 5
            i = _g(v, c, 1.4) + 0.25 * _g(v, c, 4) + (0.9 if ph == 0 else 0.35 if ph == 1 else 0) * (0.55 + 0.45 * _g(v, c, 30))
        elif sig == "jet":
            # корпус і симетричні лінії від лопаток компресора (JEM)
            c = 0.5 * w
            i = _g(v, c, 0.8) + 0.35 * _g(v, c + 12, 1.0) + 0.35 * _g(v, c - 12, 1.0)
        elif sig == "heli":
            # корпус + широкосмугові спалахи від лопатей несного гвинта (кожні 0,4 с)
            c = w + 1.5 * math.sin(t / 6)
            i = _g(v, c, 1.5) + 0.3 * _g(v, c, 5) + (0.75 if t % 4 == 0 else 0.0)
        elif sig == "prop":
            # корпус + бічні смуги від гвинта, що «дихають»
            c = w + 2 * math.sin(t / 4)
            d = 8 + 2 * math.sin(t / 2)
            i = _g(v, c, 1.2) + 0.4 * _g(v, c + d, 1.2) + 0.4 * _g(v, c - d, 1.2)
        elif sig == "wheels":
            # корпус + коливання від коліс і гусениць
            c = 0.5 * w + math.sin(t / 9)
            d = 6 * math.sin(t / 2)
            i = _g(v, c, 1.3) + 0.35 * _g(v, c + d, 2) + 0.35 * _g(v, c - d, 2)
        else:  # клатер: стабільної лінії немає, відмітка зникає й зʼявляється
            on = 1.0 if _noise(t + seed * 1000.0, -1, 0) > 0.4 else 0.25
            i = on * 0.6 * _g(v, 6 * math.sin(t / 4) + 4 * (_noise(t, -2, 0) - 0.5), 3) + 0.3 * _g(v, 0, 8)
        out.append(_r(0.05 + 0.07 * rnd() + 0.92 * i))
    return out


def lofar_row(kind: str, a: int, seed: int = 0) -> list[float]:
    """Один рядок LOFAR (усі частоти) для відліку a (2 с)."""
    sig = LOFAR_SIGNATURE.get(kind, "ship")
    out = []
    for i in range(LOFAR_BINS):
        f = (i + 0.5) / LOFAR_BINS * LOFAR_FMAX
        v = 0.22 * math.exp(-f / 140) + 0.06 + 0.06 * _noise(i + seed * 1000.0, a, 1)
        def tonal(fc: float, lvl: float, w: float = 3.0) -> None:
            nonlocal v
            v += lvl * _g(f, fc, w)
        if sig == "sub":
            tonal(22, 0.3); tonal(50, 0.5); tonal(100, 0.4); tonal(150, 0.28)
        elif sig == "uuv":
            tonal(24, 0.3); tonal(160, 0.25); tonal(320, 0.65, 2.5)
        elif sig == "ship":
            for n in range(1, 13):
                tonal(n * 25, 0.85 - 0.055 * n, 3.5)
            v += 0.15 * math.exp(-f / 300)
        elif sig == "bio":
            if (a // 5) % 2 == 0:
                tonal(260 + 120 * math.sin(a / 3), 0.6, 7)
            if a % 7 == 0:
                v += 0.45
        out.append(_r(v))
    return out


def btr_row(sources: list[tuple[float, float, bool]], r: int, port_noise: bool = True) -> list[float]:
    """Рядок водоспаду пеленгів. sources: (пеленг°, гучність 0..1, переривчастий)."""
    on = [not blink or _noise(r, idx + 100, 0) > 0.45 for idx, (_, _, blink) in enumerate(sources)]
    out = []
    for col in range(BTR_BINS):
        brg = BTR_AZ0 + (col + 0.5) * BTR_STEP
        v = 0.1 + 0.08 * _noise(r, col + 1, 0)
        if port_noise and brg < 20:
            v += 0.18 * (1 - brg / 20)
        for idx, (b, level, _) in enumerate(sources):
            if not on[idx] or level <= 0:
                continue
            d = ((brg - b + 180) % 360 - 180) / 3.2
            v += level * math.exp(-d * d)
        out.append(_r(v))
    return out
