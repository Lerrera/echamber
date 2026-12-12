import { formatDecimalFixedPoint, lamports, lamportsToSol, type Address } from "@solana/kit";

const solFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });

export function formatSol(value: bigint): string {
  return `${formatDecimalFixedPoint(solFormatter, lamportsToSol(lamports(value)))} SOL`;
}

export function shortAddress(value: Address | string): string {
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

/** Returns a short relative time, for example "5m" or "3d". */
export function timeAgo(unixSeconds: number, now = Date.now() / 1000): string {
  const seconds = Math.max(0, Math.floor(now - unixSeconds));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

/** Returns the size of a text in bytes of UTF-8. The program limits posts by bytes. */
export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}
