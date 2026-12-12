// Settings for the RPC and the wallet chain.
// Each user can use a different RPC. The app keeps that choice in localStorage.
const RPC_STORAGE_KEY = "echamber.rpcUrl";

export const DEFAULT_RPC_URL: string = import.meta.env.VITE_RPC_URL ?? "http://127.0.0.1:8899";
export const CHAIN = (import.meta.env.VITE_CHAIN ?? "solana:localnet") as `solana:${string}`;

export function getRpcUrl(): string {
  try {
    return localStorage.getItem(RPC_STORAGE_KEY) || DEFAULT_RPC_URL;
  } catch {
    return DEFAULT_RPC_URL;
  }
}

/** Saves a custom RPC URL. `null` goes back to the default. Reload the page to apply it. */
export function saveRpcUrl(url: string | null): void {
  if (url) localStorage.setItem(RPC_STORAGE_KEY, url);
  else localStorage.removeItem(RPC_STORAGE_KEY);
}
