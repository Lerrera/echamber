// Small helpers for the views.
import { CHAIN } from "./config";
import { utf8Length } from "./lib";

/** The source code of the program and this app. */
export const SOURCE_URL = "https://github.com/Lerrera/foreverink";

/** The top bar opens the settings when the window gets this event. */
export const OPEN_SETTINGS_EVENT = "foreverink:open-settings";

/** Opens the settings dialog from any part of the page. */
export function openSettings(): void {
  window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
}

/** "solana:devnet" gives "devnet". */
export const NETWORK = CHAIN.replace(/^solana:/, "");

/**
 * The text size of a post. Short posts are loud, long posts are quiet.
 * The post text is the NFT, so the text itself is the picture.
 */
export type Volume = "loud" | "big" | "normal" | "quiet";

export function volumeOf(text: string): Volume {
  const trimmed = text.trim();
  const characters = [...trimmed].length;
  const lines = trimmed.split("\n").length;
  // A long word (for example an address or a link) does not fit in large type.
  const longestWord = Math.max(0, ...trimmed.split(/\s+/).map((word) => [...word].length));
  if (characters <= 40 && lines <= 2 && longestWord <= 14) return "loud";
  if (characters <= 120 && lines <= 4 && longestWord <= 22) return "big";
  if (characters <= 280) return "normal";
  return "quiet";
}

/** Metaplex Core adds this create fee to each new asset. */
export const CORE_CREATE_FEE_SOL = 0.0015;
/** Mainnet and devnet values, from the end-to-end tests: 41 bytes cost 0.0012 SOL of rent. */
const RENT_SOL_AT_41_BYTES = 0.0012;
const RENT_SOL_PER_BYTE = 0.0012 / 459;
/** A reply also keeps the parent address (about 50 bytes). */
const PARENT_BYTES = 50;
/** A post with an image also keeps its Arweave URL (a gateway and a 43-character id). */
const IMAGE_URI_BYTES = 64;

/**
 * Returns the approximate cost of a post in SOL: rent and the Core fee.
 * Local validators use a higher rent rate. Thus, the function returns null for them.
 */
export function estimatePostCost(text: string, isReply: boolean, withImage = false): number | null {
  if (NETWORK !== "devnet" && NETWORK !== "mainnet" && NETWORK !== "testnet") return null;
  const bytes = utf8Length(text) + (isReply ? PARENT_BYTES : 0) + (withImage ? IMAGE_URI_BYTES : 0);
  const rent = RENT_SOL_AT_41_BYTES + Math.max(0, bytes - 41) * RENT_SOL_PER_BYTE;
  return CORE_CREATE_FEE_SOL + rent;
}

export function formatCost(sol: number): string {
  return `${sol.toFixed(4)} SOL`;
}

const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatFullDate(unixSeconds: number): string {
  return fullDate.format(new Date(unixSeconds * 1000));
}
