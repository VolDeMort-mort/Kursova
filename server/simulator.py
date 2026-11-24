"""Моделі руху для симульованих треків радара.

TODO: реалізувати й використовувати з server.main замість програвання moving.json.
JS-прототип цих моделей є в shared/mock/generate.mjs (straight, orbit, alongRoad, wobble) —
перенести його сюди, щоб сервер у реальному часі видавав такий самий рух.

Запланований API:

    class Track:            # id, aff, dim, kind, alt_m, model, first_seen
        def state(self, t: float) -> dict: ...   # словник RadarObject (див. shared/schema)

    class Straight(model):  # старт (lat, lon), heading_deg, speed_kmh
    class Orbit(model):     # центр, radius_m, speed_kmh, phase_deg, напрямок (+1 / -1)
    class Swarm(model):     # спільна модель ведучого + зсув і обмежене коливання кожного члена
    class Road(model):      # ламана [(lat, lon), ...], speed_kmh, початкова відстань; колона =
                            # кілька треків Road з інтервалом

    class Simulator:
        def __init__(self, tracks, seed: int): ...
        def snapshot(self, t) -> dict: ...          # {"type": "snapshot", ...}
        def step(self, t) -> dict: ...              # {"type": "delta", "upsert": [...], "remove": [...]}

Примітки:
- детермінований для заданого seed (тести, відтворювані експерименти);
- в `upsert` потрапляють лише рухомі обʼєкти; обʼєкти, що залишають район, — в `remove`;
- курс і швидкість обчислюються з послідовних позицій.
"""
