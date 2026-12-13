/**
 * Єдине місце для кольорів знаків, розмірів і таймінгів.
 * Кольори інтерфейсу (панель інструментів, панелі) — CSS-змінні в styles.css.
 */
import type { Affiliation, Dimension, ObjectKind } from './types';

export interface AffiliationStyle {
  /** Заливка рамки знака (стандартна палітра APP-6). */
  fill: string;
  /** Колір тексту підписів для цієї належності. */
  text: string;
  /** `size` для milsymbol у px (приблизно висота рамки). */
  size: number;
  /** Непрозорість знака 0..1. */
  opacity: number;
  /** Порядок малювання: більше — вище. */
  zIndex: number;
  /** Літера належності для 15-символьного літерного SIDC. */
  sidc: string;
  /** Українська назва (однина / множина). */
  label: string;
  labelPlural: string;
}

export const AFFILIATION_STYLE: Record<Affiliation, AffiliationStyle> = {
  hostile: {
    fill: '#FF8080',
    text: '#A12C2C',
    size: 30,
    opacity: 1,
    zIndex: 40,
    sidc: 'H',
    label: 'противник',
    labelPlural: 'Противник',
  },
  unknown: {
    fill: '#FFFF80',
    text: '#6E6200',
    size: 26,
    opacity: 1,
    zIndex: 30,
    sidc: 'U',
    label: 'невідомий',
    labelPlural: 'Невідомі',
  },
  friend: {
    fill: '#80E0FF',
    text: '#1F5F99',
    size: 24,
    opacity: 0.95,
    zIndex: 20,
    sidc: 'F',
    label: 'свій',
    labelPlural: 'Свої',
  },
  neutral: {
    fill: '#AAFFAA',
    text: '#2F7A3A',
    size: 18,
    opacity: 0.5,
    zIndex: 10,
    sidc: 'N',
    label: 'нейтральний',
    labelPlural: 'Нейтральні',
  },
};

/**
 * Частина Function ID (позиції 5–10) літерного SIDC для кожного середовища й типу.
 * Див. таблиці MIL-STD-2525C / APP-6(B) "air track" і "ground equipment".
 */
export const SIDC_FUNCTION: Record<Dimension, Record<ObjectKind, string>> = {
  air: { aircraft: 'MF', helicopter: 'MH', uav: 'MFQ', vehicle: '', unknown: '' },
  ground: { aircraft: '', helicopter: '', uav: '', vehicle: 'EV', unknown: '' },
};
/** Цивільні варіанти для нейтральних обʼєктів. */
export const SIDC_FUNCTION_CIVIL: Partial<Record<ObjectKind, string>> = {
  aircraft: 'CF',
  helicopter: 'CH',
};

export const KIND_LABEL: Record<ObjectKind, string> = {
  aircraft: 'літак',
  helicopter: 'гелікоптер',
  uav: 'БПЛА',
  vehicle: 'техніка',
  unknown: 'тип невідомий',
};

export const DIM_LABEL: Record<Dimension, string> = { air: 'повітряний', ground: 'наземний' };

/** Акцентні кольори, що використовуються на карті. */
export const COLORS = {
  ink: '#1C2328',
  ring: 'rgba(28,35,40,0.28)',
};

export const FONTS = {
  mono: '"IBM Plex Mono", ui-monospace, monospace',
  sans: '"IBM Plex Sans", system-ui, sans-serif',
};

export const TIMING = {
  trackMoveMs: 900,
  /** Скільки секунд обʼєкт вважається «новим». */
  newKeepSec: 60,
  newRingSec: 3,
  focusMs: 5000,
  focusAnimationMs: 600,
  threatToastMs: 8000,
};

/** Скільки попередніх позицій зберігати для кожного обʼєкта. */
export const TRAIL_LENGTH = 10;

/** Налаштування карти. */
export const MAP = {
  /** Область, яку показує кнопка «додому»: [minLon, minLat, maxLon, maxLat]. */
  homeExtent: [32.0, 49.5, 32.4, 49.7] as [number, number, number, number],
  minZoom: 7,
  maxZoom: 17,
  focusZoom: 13,
};

