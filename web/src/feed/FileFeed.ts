import type { ServerMessage } from '../types';
import { HandlerSet, type Feed, type MessageHandler } from './Feed';

/**
 * Програє записаний mock-файл (JSON-масив повідомлень сервера, див. shared/schema) у реальному
 * темпі: повідомлення з однаковим `t` утворюють один кадр, пауза між кадрами дорівнює різниці `t`.
 * Наприкінці запис іде по колу; час зсувається, щоб іти вперед, а до id подій додається номер
 * кола (інакше store відкинув би їх як дублікати).
 */
export class FileFeed implements Feed {
  private readonly handlers = new HandlerSet();
  private frames: ServerMessage[][] = [];
  private index = 0;
  private loop = 0;
  private loopShiftMs = 0;
  private timer: number | undefined;
  private paused = false;
  private started = false;

  constructor(
    private readonly url: string,
    private readonly options: { loop: boolean } = { loop: true },
  ) {}

  start(): void {
    if (this.started) return;
    this.started = true;
    this.load()
      .then(() => this.playNext())
      .catch((err) => console.error(`FileFeed: cannot load ${this.url}`, err));
  }

  pause(): void {
    this.paused = true;
    window.clearTimeout(this.timer);
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.schedule(1000);
  }

  onMessage(cb: MessageHandler): () => void {
    return this.handlers.add(cb);
  }

  private async load(): Promise<void> {
    const res = await fetch(this.url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const messages = (await res.json()) as ServerMessage[];
    this.frames = groupByTime(messages);
    if (this.frames.length > 1) {
      const first = Date.parse(this.frames[0][0].t);
      const last = Date.parse(this.frames[this.frames.length - 1][0].t);
      this.loopShiftMs = last - first + 1000;
    }
  }

  private playNext(): void {
    if (this.paused || this.frames.length === 0) return;
    if (this.index >= this.frames.length) {
      if (!this.options.loop || this.frames.length < 2) return;
      this.index = 0;
      this.loop++;
    }
    const frame = this.frames[this.index++];
    for (const msg of frame)
      this.handlers.emit(shiftMessage(msg, this.loop * this.loopShiftMs, this.loop));

    const next = this.frames[this.index];
    const delay = next ? Date.parse(next[0].t) - Date.parse(frame[0].t) : 1000;
    this.schedule(delay);
  }

  private schedule(delayMs: number): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.playNext(), Math.max(0, delayMs));
  }
}

function groupByTime(messages: ServerMessage[]): ServerMessage[][] {
  const frames: ServerMessage[][] = [];
  let lastT = '';
  for (const m of messages) {
    if (m.t !== lastT) {
      frames.push([]);
      lastT = m.t;
    }
    frames[frames.length - 1].push(m);
  }
  return frames;
}

const shiftIso = (iso: string, ms: number): string =>
  new Date(Date.parse(iso) + ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Повертає копію `msg`, зсунуту вперед у часі на `ms` (для першого кола нічого не змінює). */
export function shiftMessage(msg: ServerMessage, ms: number, loop: number): ServerMessage {
  if (ms === 0) return msg;
  const t = shiftIso(msg.t, ms);
  switch (msg.type) {
    case 'snapshot':
      return {
        ...msg,
        t,
        objects: msg.objects.map((o) => ({ ...o, first_seen: shiftIso(o.first_seen, ms) })),
      };
    case 'delta':
      return {
        ...msg,
        t,
        upsert: msg.upsert.map((o) => ({ ...o, first_seen: shiftIso(o.first_seen, ms) })),
      };
    case 'event':
      return { ...msg, t, id: `${msg.id}~${loop}` };
  }
}
