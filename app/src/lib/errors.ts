import { isSolanaError, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM } from "@solana/kit";
import { getForeverinkErrorMessage, type ForeverinkError } from "../generated";

/** Anchor gives custom program errors codes from 6000. */
const ANCHOR_ERROR_CODE_START = 6000;

/**
 * Returns a message for the user.
 * The function walks the `cause` chain to find a custom program error from foreverink.
 */
export function describeError(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; current && depth < 10; depth++) {
    if (isSolanaError(current, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM)) {
      const code = Number(current.context.code);
      if (code >= ANCHOR_ERROR_CODE_START) {
        const message = getForeverinkErrorMessage(code as ForeverinkError);
        if (message) return message;
      }
      return `Program error ${code} in instruction ${current.context.index}.`;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return error instanceof Error ? error.message : String(error);
}
