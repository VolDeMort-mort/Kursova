/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** WebSocket-адреса Python-сервера; з неї ж vite.config.ts бере адресу для проксі /ws/sea. */
  readonly VITE_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
