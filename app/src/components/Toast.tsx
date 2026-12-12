import { useEffect } from "react";
import type { TxStatus } from "../hooks";
import { CloseIcon } from "./icons";

/** Shows the state of the last transaction. Errors stay until the user closes them. */
export function Toast({ status, onDismiss }: { status: TxStatus; onDismiss: () => void }) {
  const doneId = status.state === "done" ? status.id : null;
  useEffect(() => {
    if (doneId === null) return;
    const timer = setTimeout(onDismiss, 3500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneId]);

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {status.state === "pending" && (
        <div className="toast">
          <span className="spinner" aria-hidden="true" />
          {status.label}
          {status.wallet && " Check your wallet."}
        </div>
      )}
      {status.state === "done" && <div className="toast done">{status.label}</div>}
      {status.state === "failed" && (
        <div className="toast failed" role="alert">
          <span>{status.message}</span>
          <button type="button" className="icon-button" aria-label="Close" onClick={onDismiss}>
            <CloseIcon />
          </button>
        </div>
      )}
    </div>
  );
}
