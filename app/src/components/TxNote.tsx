import type { TransactionRunner, TxStatus } from "../hooks";
import { CloseIcon } from "./icons";

/**
 * Shows the state of the last transaction in the page, next to the control that started it.
 * The note shows only if the transaction has the same `source`.
 * Errors stay until the user closes them or starts a different transaction.
 */
export function TxNote({ tx, source }: { tx: TransactionRunner; source: string }) {
  const { status } = tx;
  if (status.state === "idle" || status.source !== source) return null;
  return (
    <div className={`tx-note ${status.state}`}>
      {status.state === "pending" && <span className="spinner" aria-hidden="true" />}
      <span className="tx-note-text">{noteText(status)}</span>
      {status.state === "failed" && (
        <button type="button" className="icon-button" aria-label="Close" onClick={tx.dismiss}>
          <CloseIcon />
        </button>
      )}
    </div>
  );
}

/**
 * Tells screen readers the state of each transaction. The region is in the page from the start,
 * so that screen readers announce each change. The visible notes do not announce.
 */
export function TxAnnouncer({ status }: { status: TxStatus }) {
  return (
    <div className="visually-hidden" role="status" aria-live="polite">
      {status.state === "idle" ? "" : noteText(status)}
    </div>
  );
}

function noteText(status: Exclude<TxStatus, { state: "idle" }>): string {
  switch (status.state) {
    case "pending":
      return status.wallet ? `${status.label} Check your wallet.` : status.label;
    case "done":
      return status.label;
    case "failed":
      return status.message;
  }
}
