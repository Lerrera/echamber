import { useRpcWaiting } from "../hooks";
import { openSettings } from "../ui";

/**
 * Tells the user that a request waits for the limits of the RPC. The app limits its own requests
 * (see `app/src/lib/rpc-budget.ts`), and after an HTTP 429 all requests wait.
 */
export function RpcWait() {
  const waiting = useRpcWaiting();
  if (!waiting) return null;
  return (
    <div className="tx-note pending rpc-wait" role="status">
      <span className="spinner" aria-hidden="true" />
      <span className="tx-note-text">Waiting for the RPC limit…</span>
      <button type="button" className="text-button" onClick={openSettings}>
        RPC settings
      </button>
    </div>
  );
}
