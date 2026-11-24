/**
 * Адаптивне відображення — ЗАГЛУШКА для MVP.
 *
 * Карта викликає computeScene() після кожного оновлення даних і після кожного зсуву чи зуму
 * та малює те, що функція повернула. Зараз кожен обʼєкт повертається як окремий знак.
 *
 * TODO(adaptive): кластеризація однотипних обʼєктів в ЕКРАННИХ координатах
 *   - групувати за (aff, dim[, kind]) у радіусі в пікселях, що залежить від рівня деталізації;
 *   - противник і нові обʼєкти (вік < TIMING.newKeepSec) НІКОЛИ не групуються;
 *   - заповнювати `clusters` значеннями {members, center, aff, dim}; карта малює один знак
 *     групи з кількістю членів замість окремих знаків.
 * TODO(adaptive): розміщення підписів без накладань
 *   - кандидатні позиції (праворуч, ліворуч, вгорі, внизу), жадібно за пріоритетом
 *     (противник > нові > у зоні > невідомі > свої > нейтральні); підписи, що не влазять, відкидати;
 *   - повертати розміщення в `labels`, а карта ставить підписи за цими позиціями.
 * TODO(adaptive): три рівні деталізації за масштабом (див. detailLevel нижче)
 *   - 0 «Огляд»: кластери, підписи лише для противника й нових обʼєктів;
 *   - 1 «Середня»: без кластерів, підписи для противника, невідомих і своїх літаків;
 *   - 2 «Детальна»: усі обʼєкти, підписи з висотою та швидкістю, сліди.
 */
import type { TrackedObject } from '../store/store';

/** Що адаптивному шару треба знати про поточний вигляд карти. */
export interface SceneView {
  zoom: number;
  /** Одиниць карти (метрів EPSG:3857) на піксель. */
  resolution: number;
  /** Видима область в EPSG:3857: [minX, minY, maxX, maxY]. */
  extent: [number, number, number, number];
  /** Розмір області карти в CSS-пікселях. */
  size: [number, number];
}

export interface SceneCluster {
  aff: TrackedObject['aff'];
  dim: TrackedObject['dim'];
  members: TrackedObject[];
  /** Позиція кластера як [lon, lat]. */
  center: [number, number];
}

export interface Scene {
  /** Обʼєкти, що малюються окремо. */
  marks: TrackedObject[];
  /** Групи, що малюються одним знаком (у заглушці завжди порожньо). */
  clusters: SceneCluster[];
  level: DetailLevel;
}

export type DetailLevel = 0 | 1 | 2;

/** TODO(adaptive): підібрати пороги; можливо, гістерезис, щоб не мерехтіло на межі рівнів. */
export function detailLevel(zoom: number): DetailLevel {
  if (zoom < 11) return 0;
  if (zoom < 13) return 1;
  return 2;
}

/** ЗАГЛУШКА: повертає обʼєкти як є. */
export function computeScene(objects: TrackedObject[], view: SceneView): Scene {
  return { marks: objects, clusters: [], level: detailLevel(view.zoom) };
}
