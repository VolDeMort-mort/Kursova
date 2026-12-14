import type { Feed } from './Feed';
import { WebSocketFeed } from './WebSocketFeed';

export type { Feed, MessageHandler } from './Feed';
export { WebSocketFeed } from './WebSocketFeed';

export type FeedKind = 'ws';

/** Джерело даних: лише Python-сервер через WebSocket (адреса з VITE_WS_URL). */
export function createFeed(env: ImportMetaEnv = import.meta.env): { feed: Feed; kind: FeedKind } {
  return { feed: new WebSocketFeed(env.VITE_WS_URL || 'ws://localhost:8000/ws'), kind: 'ws' };
}
