// Shows the state of the current transaction in the corner of the screen.
import { useEffect, useState } from "react";
import type { TransactionRunner } from "../hooks";
import { CheckIcon, CloseIcon } from "./icons";

const AUTO_HIDE_MS = 4000;

/** Wallets use different texts when the user rejects a request. */
const REJECTED = /reject|denied|declined|cancel/i;

export function Toast({ tx }: { tx: TransactionRunner }) {
  const [hidden, setHidden] = useState(false);

  let kind: "pending" | "error" | "cancelled" | "success" | null = null;
  if (tx.pending) kind = "pending";
  else if (tx.error) kind = REJECTED.test(tx.error) ? "cancelled" : "error";
  else if (tx.done) kind = "success";

  // Show the toast again for each new state. Hide the success and cancel messages after a time.
  useEffect(() => {
    setHidden(false);
    if (kind === "success" || kind === "cancelled") {
      const timer = setTimeout(() => setHidden(true), AUTO_HIDE_MS);
      return () => clearTimeout(timer);
    }
  }, [kind, tx.pending, tx.error, tx.done]);

  if (!kind || hidden) return null;

  return (
    <div className={`toast ${kind}`} role={kind === "error" ? "alert" : "status"}>
      {kind === "pending" && <span className="spinner" aria-hidden="true" />}
      {kind === "success" && <CheckIcon />}
      {(kind === "error" || kind === "cancelled") && <CloseIcon />}
      <div className="toast-body">
        {kind === "pending" && (
          <>
            <strong>Waiting for confirmation</strong>
            <span>Approve the transaction in your wallet.</span>
          </>
        )}
        {kind === "success" && <strong>{tx.done}</strong>}
        {kind === "cancelled" && (
          <>
            <strong>Cancelled</strong>
            <span>You rejected the request in your wallet. The app did not send it.</span>
          </>
        )}
        {kind === "error" && (
          <>
            <strong>The transaction failed</strong>
            <span>{tx.error}</span>
          </>
        )}
      </div>
      {kind !== "pending" && (
        <button
          type="button"
          className="icon-button small"
          aria-label="Close"
          onClick={() => setHidden(true)}
        >
          <CloseIcon size={16} />
        </button>
      )}
    </div>
  );
}
