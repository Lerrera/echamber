import { rpcUrl } from "./client";

/** Returns a Solana Explorer link for the RPC that the app uses. */
export function explorerAddressUrl(address: string): string {
  const base = `https://explorer.solana.com/address/${address}`;
  if (rpcUrl.includes("devnet")) return `${base}?cluster=devnet`;
  if (rpcUrl.includes("mainnet")) return base;
  return `${base}?cluster=custom&customUrl=${encodeURIComponent(rpcUrl)}`;
}
