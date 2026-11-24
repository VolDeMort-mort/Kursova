/**
 * Контракт даних між джерелом (програвач mock-файлу / Python-сервер) і клієнтом.
 * Дзеркало shared/schema/messages.schema.json — змінювати обидва разом.
 */

export type Affiliation = 'friend' | 'hostile' | 'neutral' | 'unknown';
export type Dimension = 'air' | 'ground';
export type ObjectKind = 'aircraft' | 'helicopter' | 'uav' | 'vehicle' | 'unknown';
export type EventKind = 'threat' | 'new' | 'info';

export const AFFILIATIONS: readonly Affiliation[] = ['friend', 'hostile', 'neutral', 'unknown'];
export const OBJECT_KINDS: readonly ObjectKind[] = [
  'aircraft',
  'helicopter',
  'uav',
  'vehicle',
  'unknown',
];

/** Один трек радара. Мітки часу — рядки UTC ISO-8601. */
export interface RadarObject {
  id: string;
  aff: Affiliation;
  dim: Dimension;
  kind: ObjectKind;
  lat: number;
  lon: number;
  /** Висота, метри (0 для наземних обʼєктів). */
  alt_m: number;
  /** Курс, градуси за годинниковою стрілкою від півночі. */
  hdg_deg: number;
  spd_kmh: number;
  first_seen: string;
}

export interface SnapshotMessage {
  type: 'snapshot';
  t: string;
  objects: RadarObject[];
}

export interface DeltaMessage {
  type: 'delta';
  t: string;
  upsert: RadarObject[];
  remove: string[];
}

export interface EventMessage {
  type: 'event';
  id: string;
  t: string;
  kind: EventKind;
  /** Id повʼязаного обʼєкта. */
  obj: string;
  text: string;
}

export type ServerMessage = SnapshotMessage | DeltaMessage | EventMessage;

export type ClientMessage = { type: 'pause' } | { type: 'resume' };
