// Settings for the RPC and the wallet chain.
// Each user can use a different RPC. The app keeps that choice in localStorage.
const RPC_STORAGE_KEY = "foreverink.rpcUrl";
/** The key from the time when the app had the name "echamber". */
const OLD_RPC_STORAGE_KEY = "echamber.rpcUrl";

// Move a saved RPC from the old key to the new key, so that the rename keeps the choice.
try {
  const old = localStorage.getItem(OLD_RPC_STORAGE_KEY);
  if (old !== null) {
    if (!localStorage.getItem(RPC_STORAGE_KEY)) localStorage.setItem(RPC_STORAGE_KEY, old);
    localStorage.removeItem(OLD_RPC_STORAGE_KEY);
  }
} catch {
  // localStorage is not available (for example, in a private window). Use the default RPC.
}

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
