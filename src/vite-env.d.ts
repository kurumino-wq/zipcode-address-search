/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** zipcloud の API の URL を差し替えるとき（開発用のモックなど）に指定する */
  readonly VITE_ZIPCLOUD_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
