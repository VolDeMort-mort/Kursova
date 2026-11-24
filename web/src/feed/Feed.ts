import type { ServerMessage } from '../types';

export type MessageHandler = (msg: ServerMessage) => void;

/** Джерело повідомлень сервера. Реалізації: FileFeed (mock-файл), WebSocketFeed (сервер). */
export interface Feed {
  start(): void;
  pause(): void;
  resume(): void;
  /** Підписатися на повідомлення; повертає функцію відписки. */
  onMessage(cb: MessageHandler): () => void;
}

/** Невеликий помічник, спільний для реалізацій джерел даних. */
export class HandlerSet {
  private readonly handlers = new Set<MessageHandler>();

  add(cb: MessageHandler): () => void {
    this.handlers.add(cb);
    return () => this.handlers.delete(cb);
  }

  emit(msg: ServerMessage): void {
    for (const h of this.handlers) {
      try {
        h(msg);
      } catch (err) {
        console.error('Feed handler failed', err);
      }
    }
  }
}
