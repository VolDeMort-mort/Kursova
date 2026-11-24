/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Джерело даних: `file` програє mock-файл, `ws` підключається до Python-сервера. */
  readonly VITE_FEED?: string;
  /** WebSocket-адреса для WebSocketFeed. */
  readonly VITE_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
