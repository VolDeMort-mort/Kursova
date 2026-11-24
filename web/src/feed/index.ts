import movingUrl from '../../../shared/mock/moving.json?url';
import type { Feed } from './Feed';
import { FileFeed } from './FileFeed';
import { WebSocketFeed } from './WebSocketFeed';

export type { Feed, MessageHandler } from './Feed';
export { FileFeed } from './FileFeed';
export { WebSocketFeed } from './WebSocketFeed';

export type FeedKind = 'file' | 'ws';

/** Вибирає джерело даних за змінними середовища: VITE_FEED=file|ws, VITE_WS_URL. */
export function createFeed(env: ImportMetaEnv = import.meta.env): { feed: Feed; kind: FeedKind } {
  if (env.VITE_FEED === 'ws') {
    return { feed: new WebSocketFeed(env.VITE_WS_URL || 'ws://localhost:8000/ws'), kind: 'ws' };
  }
  return { feed: new FileFeed(movingUrl), kind: 'file' };
}
