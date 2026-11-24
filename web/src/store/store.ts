import { TRAIL_LENGTH } from '../config';
import type { EventMessage, RadarObject, ServerMessage } from '../types';

export interface TrackedObject extends RadarObject {
  /** Попередні позиції як [lon, lat], найновіша перша, не більше TRAIL_LENGTH. */
  trail: [number, number][];
  /** `first_seen`, перетворений у мілісекунди epoch. */
  firstSeenMs: number;
}

export interface StoredEvent extends EventMessage {
  /** Реальний час (Date.now()), коли клієнт отримав подію. */
  receivedAt: number;
}

export interface StoreChange {
  /** Події, що надійшли з попереднього сповіщення, найстаріша перша. */
  newEvents: StoredEvent[];
  /** true, якщо snapshot замінив усі обʼєкти. */
  snapshot: boolean;
}

export type StoreListener = (change: StoreChange) => void;

const MAX_EVENTS = 300;
/** Час даних екстраполюється між повідомленнями щонайбільше на стільки (для плавних анімацій). */
const MAX_EXTRAPOLATION_MS = 1000;

/**
 * Стан клієнта, зібраний з повідомлень сервера: поточні обʼєкти (зі слідами й віком) і журнал
 * подій. Слухачі сповіщаються раз на мікрозадачу, тож кадр із кількох повідомлень дає одне
 * сповіщення.
 */
export class Store {
  private readonly objectMap = new Map<string, TrackedObject>();
  private eventList: StoredEvent[] = [];
  private readonly eventIds = new Set<string>();
  private readonly listeners = new Set<StoreListener>();
  private pending: StoreChange | null = null;
  private feedMs = 0;
  private feedWall = 0;
  private lastMessageMs = 0;
  private paused = false;

  objects(): TrackedObject[] {
    return [...this.objectMap.values()];
  }

  get(id: string): TrackedObject | undefined {
    return this.objectMap.get(id);
  }

  /** Події, найновіша перша. */
  events(): readonly StoredEvent[] {
    return this.eventList;
  }

  subscribe(fn: StoreListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    if (paused) this.feedMs = this.feedTime();
    else this.feedWall = performance.now();
    this.paused = paused;
    this.notifyLater({ newEvents: [], snapshot: false });
  }

  /** Час останнього отриманого кадру (epoch ms), 0 до появи даних. */
  lastMessageTime(): number {
    return this.lastMessageMs;
  }

  /** Поточний час даних (epoch ms), плавно екстраполюється між кадрами, якщо не пауза. */
  feedTime(): number {
    if (!this.feedMs || this.paused) return this.feedMs;
    return this.feedMs + Math.min(MAX_EXTRAPOLATION_MS, performance.now() - this.feedWall);
  }

  /** Вік обʼєкта в секундах часу даних. */
  ageSec(o: TrackedObject): number {
    return Math.max(0, (this.feedTime() - o.firstSeenMs) / 1000);
  }

  apply(msg: ServerMessage): void {
    switch (msg.type) {
      case 'snapshot':
        this.objectMap.clear();
        for (const o of msg.objects) this.upsert(o);
        this.setTime(msg.t, true);
        this.notifyLater({ newEvents: [], snapshot: true });
        break;
      case 'delta':
        for (const o of msg.upsert) this.upsert(o);
        for (const id of msg.remove) this.objectMap.delete(id);
        this.setTime(msg.t, false);
        this.notifyLater({ newEvents: [], snapshot: false });
        break;
      case 'event': {
        if (this.eventIds.has(msg.id)) return;
        const ev: StoredEvent = { ...msg, receivedAt: Date.now() };
        this.eventIds.add(ev.id);
        this.eventList = [ev, ...this.eventList];
        if (this.eventList.length > MAX_EVENTS) {
          for (const old of this.eventList.splice(MAX_EVENTS)) this.eventIds.delete(old.id);
        }
        this.notifyLater({ newEvents: [ev], snapshot: false });
        break;
      }
    }
  }

  private upsert(o: RadarObject): void {
    const prev = this.objectMap.get(o.id);
    let trail: [number, number][] = [];
    if (prev) {
      trail = prev.trail;
      if (prev.lat !== o.lat || prev.lon !== o.lon) {
        trail = [[prev.lon, prev.lat] as [number, number], ...trail].slice(0, TRAIL_LENGTH);
      }
    }
    const firstSeenMs = Date.parse(o.first_seen);
    this.objectMap.set(o.id, {
      ...o,
      trail,
      firstSeenMs: Number.isNaN(firstSeenMs) ? Date.now() : firstSeenMs,
    });
  }

  private setTime(t: string, reset: boolean): void {
    const ms = Date.parse(t);
    if (Number.isNaN(ms)) return;
    this.lastMessageMs = ms;
    this.feedMs = reset ? ms : Math.max(this.feedMs, ms);
    this.feedWall = performance.now();
  }

  private notifyLater(change: StoreChange): void {
    if (this.pending) {
      this.pending.newEvents.push(...change.newEvents);
      this.pending.snapshot ||= change.snapshot;
      return;
    }
    this.pending = { newEvents: [...change.newEvents], snapshot: change.snapshot };
    queueMicrotask(() => {
      const c = this.pending;
      this.pending = null;
      if (!c) return;
      for (const fn of this.listeners) fn(c);
    });
  }
}

export function createStore(): Store {
  return new Store();
}
