import { useState } from "react";
import { rpcUrl } from "../client";
import { CHAIN, DEFAULT_RPC_URL, saveRpcUrl } from "../config";
import { ECHAMBER_PROGRAM_ADDRESS } from "../generated";

export function Settings() {
  const [value, setValue] = useState(rpcUrl);
  const save = (url: string | null) => {
    saveRpcUrl(url);
    window.location.reload();
  };
  return (
    <section className="card">
      <h2>Settings</h2>
      <p className="small muted">
        echamber reads all data from the RPC. Use any Solana RPC. The app does not need its own
        server.
      </p>
      <label className="stack">
        RPC URL
        <input value={value} onChange={(event) => setValue(event.target.value.trim())} />
      </label>
      <div className="row">
        <button disabled={!value || value === rpcUrl} onClick={() => save(value)}>
          Save and reload
        </button>
        {rpcUrl !== DEFAULT_RPC_URL && (
          <button className="secondary" onClick={() => save(null)}>
            Use default
          </button>
        )}
      </div>
      <p className="small muted">
        Wallet chain: <span className="mono">{CHAIN}</span>
        <br />
        Program: <span className="mono">{ECHAMBER_PROGRAM_ADDRESS}</span>
      </p>
    </section>
  );
}
