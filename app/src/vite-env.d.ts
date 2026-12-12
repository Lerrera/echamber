/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The default RPC URL. Users can change it in the settings. */
  readonly VITE_RPC_URL?: string;
  /** The Wallet Standard chain, for example "solana:devnet". */
  readonly VITE_CHAIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
