import type { ClientMessage, ServerMessage } from '../types';
import { HandlerSet, type Feed, type MessageHandler } from './Feed';

/**
 * Отримує повідомлення сервера через WebSocket (Python-сервер, див. /server).
 * Перепідключається з експоненційною затримкою; пауза й продовження надсилаються серверу як
 * {"type":"pause"} / {"type":"resume"} і повторюються після перепідключення.
 */
export class WebSocketFeed implements Feed {
  private readonly handlers = new HandlerSet();
  private ws: WebSocket | undefined;
  private paused = false;
  private started = false;
  private retry = 0;

  constructor(private readonly url: string) {}

  start(): void {
    if (this.started) return;
    this.started = true;
    this.connect();
  }

  pause(): void {
    this.paused = true;
    this.send({ type: 'pause' });
  }

  resume(): void {
    this.paused = false;
    this.send({ type: 'resume' });
  }

  onMessage(cb: MessageHandler): () => void {
    return this.handlers.add(cb);
  }

  private connect(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      if (this.paused) this.send({ type: 'pause' });
    };
    ws.onmessage = (e: MessageEvent<string>) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(e.data) as ServerMessage;
      } catch {
        console.warn('WebSocketFeed: not JSON', e.data);
        return;
      }
      this.handlers.emit(msg);
    };
    ws.onclose = () => {
      const delay = Math.min(10_000, 1000 * 2 ** this.retry++);
      console.warn(`WebSocketFeed: closed, reconnecting in ${delay} ms`);
      window.setTimeout(() => this.connect(), delay);
    };
  }

  private send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }
}
