/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ATELIER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
