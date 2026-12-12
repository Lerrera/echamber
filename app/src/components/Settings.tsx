import { useState } from "react";
import { rpcUrl } from "../client";
import { CHAIN, DEFAULT_RPC_URL, saveRpcUrl } from "../config";
import { explorerAddressUrl } from "../explorer";
import { ECHAMBER_PROGRAM_ADDRESS, type Config } from "../generated";
import { shortAddress } from "../lib";
import { ExternalIcon, SettingsIcon } from "./icons";

/** Explains what a post is. The values come from the on-chain config. */
export function About({ config }: { config: Config | null }) {
  const royalty = config ? `${config.royaltyBps / 100}%` : "a";
  return (
    <section className="card about">
      <h2>How echamber works</h2>
      <ul>
        <li>Each post is a Metaplex Core NFT. The text is on-chain.</li>
        <li>Nobody can edit a post. Only its owner can burn it.</li>
        <li>Owners can transfer or sell posts. The author gets {royalty} royalty on sales.</li>
      </ul>
    </section>
  );
}

export function Settings() {
  const [value, setValue] = useState(rpcUrl);
  const save = (url: string | null) => {
    saveRpcUrl(url);
    window.location.reload();
  };
  return (
    <details className="card settings">
      <summary>
        <SettingsIcon size={16} /> Network settings
      </summary>
      <div className="stack">
        <p className="small muted">
          echamber reads all data from the RPC. Use any Solana RPC. The app does not need its own
          server.
        </p>
        <label className="field">
          <span className="field-label">RPC URL</span>
          <input value={value} onChange={(event) => setValue(event.target.value.trim())} />
        </label>
        <div className="row">
          <button
            type="button"
            className="button primary"
            disabled={!value || value === rpcUrl}
            onClick={() => save(value)}
          >
            Save and reload
          </button>
          {rpcUrl !== DEFAULT_RPC_URL && (
            <button type="button" className="button secondary" onClick={() => save(null)}>
              Use default
            </button>
          )}
        </div>
        <dl className="facts small">
          <dt>Wallet chain</dt>
          <dd className="mono">{CHAIN}</dd>
          <dt>Program</dt>
          <dd>
            <a
              className="mono"
              href={explorerAddressUrl(ECHAMBER_PROGRAM_ADDRESS)}
              target="_blank"
              rel="noreferrer"
            >
              {shortAddress(ECHAMBER_PROGRAM_ADDRESS)} <ExternalIcon size={12} />
            </a>
          </dd>
        </dl>
      </div>
    </details>
  );
}
