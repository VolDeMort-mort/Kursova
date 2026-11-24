#!/usr/bin/env node
/**
 * Детермінований генератор mock-даних для MVP карти радара.
 *
 * Запуск (з кореня репозиторію):  node shared/mock/generate.mjs
 *
 * Записує:
 *   shared/mock/moving.json  — snapshot (~25 обʼєктів) + 90 дельт (1 на секунду) + події
 *   shared/zones.geojson     — коло зони обмеження польотів, обʼєкт охорони, точка РЛС
 *
 * Кожен mock-файл — це JSON-масив повідомлень сервера (див. shared/schema/messages.schema.json),
 * упорядкований за часом. Повідомлення з однаковим `t` утворюють один кадр; програвачі надсилають
 * один кадр на секунду.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHARED = join(HERE, "..");

// ---------------------------------------------------------------------------
// Детермінована випадковість і час
// ---------------------------------------------------------------------------

const SEED = 20261109;

function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);

const T0 = Date.UTC(2026, 10, 9, 14, 30, 0);
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

// ---------------------------------------------------------------------------
// Геометрія (локальне наближення плоскої Землі, достатнє для району 30 км)
// ---------------------------------------------------------------------------

const M_PER_DEG_LAT = 111320;
const mPerDegLon = (lat) => M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
/** Зсунути точку [lat, lon] на задані метри на північ / схід. */
const offset = ([lat, lon], dNorth, dEast) => [
  lat + dNorth / M_PER_DEG_LAT,
  lon + dEast / mPerDegLon(lat),
];
/** Перемістити точку [lat, lon] за курсом (градуси від півночі) на `d` метрів. */
const move = (p, hdg, d) => {
  const r = (hdg * Math.PI) / 180;
  return offset(p, d * Math.cos(r), d * Math.sin(r));
};
const dist = (a, b) =>
  Math.hypot(
    (b[0] - a[0]) * M_PER_DEG_LAT,
    (b[1] - a[1]) * mPerDegLon((a[0] + b[0]) / 2),
  );
const bearing = (a, b) =>
  ((Math.atan2(
    (b[1] - a[1]) * mPerDegLon((a[0] + b[0]) / 2),
    (b[0] - a[0]) * M_PER_DEG_LAT,
  ) *
    180) /
    Math.PI +
    360) %
  360;
const ms = (kmh) => kmh / 3.6;
const r5 = (x) => Math.round(x * 1e5) / 1e5;

// ---------------------------------------------------------------------------
// Географія (вигаданого) району: ~49.5–49.7 N, 32.0–32.4 E
// ---------------------------------------------------------------------------

const RADAR = [49.6, 32.2];
const RADAR_RANGES_KM = [5, 10, 15];
const ZONE = { center: [49.62, 32.17], radius: 3000 };
const PROTECTED = [
  [49.638, 32.295],
  [49.652, 32.301],
  [49.65, 32.322],
  [49.636, 32.318],
];
const ROAD = [
  [49.53, 32.215],
  [49.555, 32.205],
  [49.575, 32.212],
  [49.6, 32.206],
  [49.625, 32.215],
  [49.66, 32.21],
  [49.7, 32.205],
];
const AREA_EXIT_LON = 32.42;

const KIND_UA = {
  aircraft: "літак",
  helicopter: "гелікоптер",
  uav: "БПЛА",
  vehicle: "техніка",
  unknown: "тип невідомий",
};
const AFF_UA = {
  friend: "свій",
  hostile: "противник",
  neutral: "нейтральний",
  unknown: "невідомий",
};
const AFF_PLURAL_UA = {
  friend: "свої",
  hostile: "противник",
  neutral: "нейтральні",
  unknown: "невідомі",
};

// ---------------------------------------------------------------------------
// Моделі руху: кожна повертає функцію (tSeconds) => [lat, lon]
// ---------------------------------------------------------------------------

const straight = (p, hdg, kmh) => (t) => move(p, hdg, ms(kmh) * t);
const orbit = (center, radius, kmh, phaseDeg, dir) => (t) =>
  move(
    center,
    phaseDeg + (dir * ms(kmh) * t * 180) / (Math.PI * radius),
    radius,
  );
function pointAlong(path, s) {
  for (let i = 0; i < path.length - 1; i++) {
    const d = dist(path[i], path[i + 1]);
    if (s <= d) {
      const k = s / d;
      return [
        path[i][0] + (path[i + 1][0] - path[i][0]) * k,
        path[i][1] + (path[i + 1][1] - path[i][1]) * k,
      ];
    }
    s -= d;
  }
  return path[path.length - 1];
}
const alongRoad = (path, kmh, s0) => (t) => pointAlong(path, s0 + ms(kmh) * t);
/** Додає плавне обмежене коливання (у метрах) до іншої моделі руху — для членів рою. */
const wobble = (base, amp, period, phase) => (t) =>
  offset(
    base(t),
    amp * Math.sin((2 * Math.PI * t) / period + phase),
    amp * Math.cos((2 * Math.PI * t) / (period * 1.3) + phase),
  );

// ---------------------------------------------------------------------------
// Симуляція → список повідомлень
// ---------------------------------------------------------------------------

/**
 * @param specs     описи обʼєктів: {id, aff, dim, kind, alt, path, appear?, hdg?, group?, exitsArea?}
 * @param duration  скільки секунд дельт після початкового snapshot
 * @param infos     заплановані інформаційні події: {at, obj, text}
 * @param evPrefix  префікс для id подій
 */
function simulate(specs, duration, infos, evPrefix) {
  const msgs = [];
  let evN = 0;
  const event = (t, kind, obj, text) =>
    msgs.push({
      type: "event",
      id: `${evPrefix}-${String(++evN).padStart(3, "0")}`,
      t: iso(T0 + t * 1000),
      kind,
      obj,
      text,
    });

  for (const s of specs) {
    s.appear ??= 0;
    s.firstSeen =
      s.appear > 0
        ? T0 + s.appear * 1000
        : T0 - (300 + Math.floor(rand() * 900)) * 1000;
  }

  const state = (s, t) => {
    const p = s.path(t);
    const q = s.path(t + 1);
    const d = dist(p, q);
    const moving = d > 0.05;
    return {
      id: s.id,
      aff: s.aff,
      dim: s.dim,
      kind: s.kind,
      lat: r5(p[0]),
      lon: r5(p[1]),
      alt_m: s.alt,
      hdg_deg: Math.round(moving ? bearing(p, q) : (s.hdg ?? 0)) % 360,
      spd_kmh: Math.round(d * 3.6),
      first_seen: iso(s.firstSeen),
    };
  };
  const isMoving = (s, t) => dist(s.path(t), s.path(t + 1)) > 0.05;
  const watchesZone = (s) =>
    s.dim === "air" && (s.aff === "hostile" || s.aff === "unknown");
  const inZone = (s, t) => dist(s.path(t), ZONE.center) < ZONE.radius;

  const removed = new Set();
  const zoneState = new Map(); // id або група -> всередині?

  // Кадр 0: snapshot.
  msgs.push({
    type: "snapshot",
    t: iso(T0),
    objects: specs.filter((s) => s.appear === 0).map((s) => state(s, 0)),
  });
  for (const s of specs)
    if (s.appear === 0 && watchesZone(s)) zoneState.set(s.group ?? s.id, false);
  for (const i of infos.filter((i) => i.at === 0))
    event(0, "info", i.obj, i.text);

  for (let t = 1; t <= duration; t++) {
    const upsert = [];
    const remove = [];
    const pending = [];
    const groupInside = new Map();

    for (const s of specs) {
      if (s.appear > t || removed.has(s.id)) continue;
      const appeared = s.appear === t;
      if (appeared || isMoving(s, t - 1)) upsert.push(state(s, t));
      if (appeared) {
        pending.push([
          "new",
          s.id,
          `Новий обʼєкт ${s.id}: ${s.dim === "air" ? "повітряний" : "наземний"}, ${KIND_UA[s.kind]}, ${AFF_UA[s.aff]}`,
        ]);
      }
      if (s.exitsArea && s.path(t)[1] > AREA_EXIT_LON) {
        removed.add(s.id);
        upsert.pop();
        remove.push(s.id);
        pending.push([
          "info",
          s.id,
          `${s.id} (${KIND_UA[s.kind]}, ${AFF_UA[s.aff]}) залишив район спостереження`,
        ]);
        continue;
      }
      if (watchesZone(s)) {
        const inside = inZone(s, t);
        if (s.group) {
          const g = groupInside.get(s.group) ?? {
            inside: false,
            first: s,
            n: 0,
          };
          g.inside ||= inside;
          g.n++;
          groupInside.set(s.group, g);
        } else {
          if (inside && !zoneState.get(s.id)) {
            pending.push([
              "threat",
              s.id,
              `${s.id} (${KIND_UA[s.kind]}, ${AFF_UA[s.aff]}) у зоні обмеження польотів`,
            ]);
          }
          zoneState.set(s.id, inside);
        }
      }
    }
    // Одна подія на рій, а не на кожного члена.
    for (const [group, g] of groupInside) {
      if (g.inside && !zoneState.get(group)) {
        pending.push([
          "threat",
          g.first.id,
          `Група ${KIND_UA[g.first.kind]} з ${g.n} од. (${AFF_PLURAL_UA[g.first.aff]}) у зоні обмеження польотів`,
        ]);
      }
      zoneState.set(group, g.inside);
    }

    msgs.push({ type: "delta", t: iso(T0 + t * 1000), upsert, remove });
    for (const [kind, obj, text] of pending) event(t, kind, obj, text);
    for (const i of infos.filter((i) => i.at === t))
      event(t, "info", i.obj, i.text);
  }
  return msgs;
}

// ---------------------------------------------------------------------------
// Набори даних
// ---------------------------------------------------------------------------

function movingSpecs() {
  const s = [];
  const add = (o) => s.push({ alt: 0, ...o });

  // Рій із 6 невідомих БПЛА летить разом до зони обмеження.
  const swarmCenter = straight(offset(ZONE.center, 3900, 3400), 228, 170);
  for (let i = 0; i < 6; i++) {
    const dn = (rand() - 0.5) * 400;
    const de = (rand() - 0.5) * 400;
    const ph = rand() * Math.PI * 2;
    add({
      id: `U-${10 + i}`,
      aff: "unknown",
      dim: "air",
      kind: "uav",
      alt: 250 + Math.round(rand() * 150),
      group: "swarm-1",
      path: wobble((t) => offset(swarmCenter(t), dn, de), 40, 9, ph),
    });
  }

  // Колона з 5 одиниць своєї техніки на дорозі, рух на північ.
  for (let i = 0; i < 5; i++) {
    add({ id: `F-${10 + i}`, aff: "friend", dim: "ground", kind: "vehicle", path: alongRoad(ROAD, 40, 2600 - i * 70) });
  }

  // 2 свої літаки на орбіті навколо РЛС, у протилежних напрямках.
  add({ id: "F-01", aff: "friend", dim: "air", kind: "aircraft", alt: 6000, path: orbit(RADAR, 9000, 620, 0, 1) });
  add({ id: "F-02", aff: "friend", dim: "air", kind: "aircraft", alt: 6500, path: orbit(RADAR, 9000, 620, 180, -1) });

  // 3 цивільні літаки на прямих курсах (N-03 залишає район).
  for (let i = 0; i < 3; i++) {
    add({
      id: `N-0${i + 1}`,
      aff: "neutral",
      dim: "air",
      kind: "aircraft",
      alt: 9000 + i * 1000,
      exitsArea: true,
      path: straight([49.54 + i * 0.05, 31.95 + i * 0.11], 78 + i * 2, 790 + i * 20),
    });
  }

  // 3 цивільні автомобілі біля сіл.
  [
    [49.575, 32.12],
    [49.64, 32.26],
    [49.555, 32.3],
  ].forEach((v, i) =>
    add({ id: `N-1${i}`, aff: "neutral", dim: "ground", kind: "vehicle", path: orbit(v, 200, 30, i * 120, 1) }),
  );

  // Обʼєкти противника; літаки перетинають зону обмеження (входять на ~31, ~57, ~75 с).
  add({ id: "H-01", aff: "hostile", dim: "air", kind: "aircraft", alt: 3500, path: straight(offset(ZONE.center, 9000, 400), 182, 720) });
  add({ id: "H-02", aff: "hostile", dim: "air", kind: "aircraft", alt: 4200, path: straight(offset(ZONE.center, 13500, -1500), 174, 680) });
  add({ id: "H-03", aff: "hostile", dim: "air", kind: "helicopter", alt: 300, path: straight(offset(ZONE.center, 4500, 6000), 233, 220) });
  add({ id: "H-11", aff: "hostile", dim: "ground", kind: "vehicle", path: straight([49.68, 32.06], 160, 18) });

  // Невідомі цілі.
  add({ id: "U-01", aff: "unknown", dim: "air", kind: "unknown", alt: 1500, path: straight([49.56, 32.03], 70, 300) });
  add({ id: "U-02", aff: "unknown", dim: "ground", kind: "unknown", path: straight([49.66, 32.36], 250, 8) });

  // Нові обʼєкти, що зʼявляються посеред запису.
  add({ id: "U-30", aff: "unknown", dim: "air", kind: "uav", alt: 500, appear: 20, path: straight(offset(RADAR, -7000, -9000), 40, 160) });
  add({ id: "U-31", aff: "unknown", dim: "air", kind: "helicopter", alt: 300, appear: 50, path: straight([49.52, 32.33], 320, 180) });

  return s;
}

const movingInfos = [
  { at: 0, obj: "F-01", text: "Свої літаки F-01, F-02 на патрулюванні навколо РЛС" },
  { at: 3, obj: "U-10", text: "Виявлено групу з 6 БПЛА, рух на південний захід" },
  { at: 6, obj: "F-10", text: "Колона своєї техніки (5 од.) рухається дорогою на північ" },
];

function zonesGeoJson() {
  const ring = [];
  for (let i = 0; i <= 64; i++) {
    const p = move(ZONE.center, (i * 360) / 64, ZONE.radius);
    ring.push([r5(p[1]), r5(p[0])]);
  }
  const poly = PROTECTED.map(([lat, lon]) => [lon, lat]);
  poly.push(poly[0]);
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: "zone-restricted-1",
        properties: {
          kind: "restricted",
          name: "Зона обмеження польотів",
          center: [ZONE.center[1], ZONE.center[0]],
          radius_m: ZONE.radius,
        },
        geometry: { type: "Polygon", coordinates: [ring] },
      },
      {
        type: "Feature",
        id: "zone-protected-1",
        properties: { kind: "protected", name: "Обʼєкт охорони" },
        geometry: { type: "Polygon", coordinates: [poly] },
      },
      {
        type: "Feature",
        id: "radar-1",
        properties: { kind: "radar", name: "РЛС", ranges_km: RADAR_RANGES_KM },
        geometry: { type: "Point", coordinates: [RADAR[1], RADAR[0]] },
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Запис файлів
// ---------------------------------------------------------------------------

/** Одне повідомлення на рядок: зручні diff-и, і це все одно валідний JSON. */
const asLines = (msgs) => "[\n" + msgs.map((m) => JSON.stringify(m)).join(",\n") + "\n]\n";

const outputs = {
  [join(HERE, "moving.json")]: asLines(simulate(movingSpecs(), 90, movingInfos, "ev")),
  [join(SHARED, "zones.geojson")]: JSON.stringify(zonesGeoJson(), null, 2) + "\n",
};
for (const [file, text] of Object.entries(outputs)) {
  writeFileSync(file, text, "utf8");
  console.log(`wrote ${file}`);
}
