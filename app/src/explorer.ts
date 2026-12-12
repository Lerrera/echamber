import { rpcUrl } from "./client";

/** Returns a Solana Explorer link for the RPC that the app uses. `tab` opens a tab, such as "idl". */
export function explorerAddressUrl(address: string, tab?: string): string {
  const base = `https://explorer.solana.com/address/${address}${tab ? `/${tab}` : ""}`;
  if (rpcUrl.includes("devnet")) return `${base}?cluster=devnet`;
  if (rpcUrl.includes("mainnet")) return base;
  return `${base}?cluster=custom&customUrl=${encodeURIComponent(rpcUrl)}`;
}
