/**
 * Єдине місце для кольорів знаків, розмірів і таймінгів.
 * Кольори інтерфейсу (панель інструментів, панелі) — CSS-змінні в styles.css.
 */
import type { Affiliation, Dimension, EventKind, ObjectKind } from './types';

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
  /** Фон і рамка підпису звичайного обʼєкта. */
  labelBg: 'rgba(255,255,255,0.92)',
  labelLine: 'rgba(28,35,40,0.35)',
  /** Бурштиновий акцент нових обʼєктів: спокійне кільце, бейдж «Н», рамка підпису. */
  amber: '#C27A00',
  /** Яскраве кільце, що звужується в перші секунди після появи. */
  amberBright: '#FF9F1A',
  /** Фон підпису нового обʼєкта. */
  amberBg: '#FFE3A8',
};

/** Підписи обʼєктів на карті. */
export const LABEL = {
  /** Відступ від правого краю знака до підпису, px. */
  gapPx: 6,
  fontPx: 12,
};

/** Позначка нових обʼєктів. */
export const NEW_MARK = {
  /** Радіус, з якого починає звужуватися яскраве кільце, px. */
  ringStartPx: 70,
  /** На скільки px кільце більше за знак наприкінці звуження і далі. */
  ringPadPx: 4,
  ringWidthPx: 2.5,
  /** Запас zIndex, щоб нові обʼєкти малювалися поверх інших. */
  zBoost: 50,
};

export const FONTS = {
  mono: '"IBM Plex Mono", ui-monospace, monospace',
  sans: '"IBM Plex Sans", system-ui, sans-serif',
};

export const TIMING = {
  /** Скільки секунд обʼєкт вважається «новим». */
  newKeepSec: 60,
  /** Скільки секунд після появи звужується яскраве кільце нового обʼєкта. */
  newRingSec: 3,
  focusMs: 5000,
  focusAnimationMs: 600,
  /** Скільки мілісекунд (реального часу) подія вважається свіжою. */
  eventFreshMs: 60_000,
  /** Як часто перераховувати свіжість подій (лічильник має гаснути навіть на паузі). */
  eventsTickMs: 1000,
  /** Скільки висить повідомлення «обʼєкта вже немає» в панелі подій. */
  eventsStatusMs: 2000,
};

export interface EventKindStyle {
  /** Мітка виду в списку подій. */
  label: string;
  /** Колір тексту мітки. */
  color: string;
  /** Фон мітки. */
  bg: string;
}

/** Вигляд міток видів подій. */
export const EVENT_KIND: Record<EventKind, EventKindStyle> = {
  threat: { label: 'ЗАГРОЗА', color: '#A12C2C', bg: '#FDE2E0' },
  new: { label: 'НОВИЙ', color: '#7A4F00', bg: '#FFE3A8' },
  info: { label: 'ІНФО', color: '#3D464D', bg: '#E6E9E3' },
};

/** Панель «Події» і лічильник на кнопці. */
export const EVENTS_UI = {
  /** Скільки останніх подій показувати до відкриття журналу. */
  recentCount: 5,
  /** Фон свіжої події в списку. */
  freshBg: '#FFF6DF',
  /** Лічильник на кнопці: є свіжа загроза. */
  badgeThreatBg: '#C62828',
  badgeThreatInk: '#FFFFFF',
  /** Лічильник на кнопці: свіжі події без загроз. */
  badgeBg: '#F2B33D',
  badgeInk: '#1C2328',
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

