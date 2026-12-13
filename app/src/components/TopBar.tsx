import { useEffect, useState } from "react";
import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useWallets,
  WalletReadyGate,
} from "@solana/kit-plugin-wallet/react";
import type { AppClient } from "../client";
import { DEFAULT_RPC_URL, getRpcUrl, saveRpcUrl } from "../config";
import { explorerAddressUrl } from "../explorer";
import { useCopy } from "../hooks";
import { shortAddress, type ProfileEntry } from "../lib";
import { aboutHref, hrefFor, profileHref } from "../route";
import { NETWORK, OPEN_SETTINGS_EVENT } from "../ui";
import { Dialog } from "./Dialog";
import { Menu } from "./Menu";

type TopBarProps = {
  client: AppClient;
  /** The profile of the connected wallet, if it has one. */
  profile: ProfileEntry | null;
};

export function TopBar({
  client,
  profile,
  onAbout,
}: TopBarProps & {
  /** True while a page of the about section is open. */
  onAbout: boolean;
}) {
  const [settings, setSettings] = useState(false);
  // Other parts of the page can open the settings, for example the note about the RPC limit.
  useEffect(() => {
    const open = () => setSettings(true);
    window.addEventListener(OPEN_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, open);
  }, []);
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a href={hrefFor({ kind: "feed" })} className="wordmark" aria-label="foreverink home">
          foreverink
          <span className="echo" aria-hidden="true">
            ink
          </span>
          <span className="echo second" aria-hidden="true">
            nk
          </span>
        </a>
        {NETWORK !== "mainnet" && (
          <span
            className={NETWORK === "localnet" ? "network local" : "network"}
            title={`Network: ${NETWORK}`}
          >
            <span className="network-name">{NETWORK}</span>
          </span>
        )}
        <div className="topbar-actions">
          <a
            href={aboutHref("overview")}
            className="text-button"
            aria-current={onAbout ? "true" : undefined}
          >
            About
          </a>
          <button type="button" className="text-button" onClick={() => setSettings(true)}>
            Settings
          </button>
          <WalletReadyGate client={client} fallback={<span className="button">Wallet</span>}>
            <WalletButton client={client} profile={profile} />
          </WalletReadyGate>
        </div>
      </div>
      <Dialog open={settings} onClose={() => setSettings(false)} title="Settings">
        <Settings onCancel={() => setSettings(false)} />
      </Dialog>
    </header>
  );
}

/** The connect button. After the connection, a menu with the wallet and the profile. */
export function WalletButton({ client, profile }: TopBarProps) {
  const wallets = useWallets(client);
  const connected = useConnectedWallet(client);
  const { dispatch: connect, isRunning } = useConnect(client);
  const { dispatch: disconnect } = useDisconnect(client);
  const { copied, copy } = useCopy();

  if (connected) {
    const wallet = connected.account.address;
    return (
      <Menu
        label="Wallet menu"
        triggerClassName="button wallet"
        trigger={
          <span className="wallet-name">{profile?.data.displayName || shortAddress(wallet)}</span>
        }
      >
        {(close) => (
          <>
            <p className="menu-note">
              {connected.wallet.name} <span className="faint">{shortAddress(wallet)}</span>
            </p>
            {profile && (
              <a role="menuitem" href={profileHref(profile.address)} onClick={close}>
                Your profile
              </a>
            )}
            <button type="button" role="menuitem" onClick={() => copy(wallet)}>
              {copied ? "Copied" : "Copy wallet address"}
            </button>
            <a
              role="menuitem"
              href={explorerAddressUrl(wallet)}
              target="_blank"
              rel="noreferrer"
              onClick={close}
            >
              View wallet in Explorer
            </a>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close();
                disconnect();
              }}
            >
              Disconnect
            </button>
          </>
        )}
      </Menu>
    );
  }

  if (wallets.length === 0) {
    return (
      <a
        className="button primary"
        href="https://solana.com/solana-wallets"
        target="_blank"
        rel="noreferrer"
      >
        Get a wallet
      </a>
    );
  }

  if (wallets.length === 1) {
    const [only] = wallets;
    return (
      <button
        type="button"
        className="button primary"
        disabled={isRunning}
        onClick={() => connect(only)}
      >
        {isRunning ? "Connecting…" : "Connect"}
      </button>
    );
  }

  return (
    <Menu
      label="Connect a wallet"
      triggerClassName="button primary"
      trigger={isRunning ? "Connecting…" : "Connect"}
    >
      {(close) =>
        wallets.map((wallet) => (
          <button
            type="button"
            role="menuitem"
            key={wallet.name}
            disabled={isRunning}
            onClick={() => {
              close();
              connect(wallet);
            }}
          >
            <img className="wallet-icon" src={wallet.icon} alt="" width={20} height={20} />
            {wallet.name}
          </button>
        ))
      }
    </Menu>
  );
}

function Settings({ onCancel }: { onCancel: () => void }) {
  const current = getRpcUrl();
  const [url, setUrl] = useState(current);
  let valid = false;
  try {
    valid = ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    valid = false;
  }
  const apply = (value: string | null) => {
    saveRpcUrl(value);
    window.location.reload();
  };
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) apply(url === DEFAULT_RPC_URL ? null : url);
      }}
    >
      <label className="field">
        <span className="field-label">RPC URL</span>
        <input
          value={url}
          spellCheck={false}
          inputMode="url"
          aria-invalid={!valid}
          onChange={(event) => setUrl(event.target.value.trim())}
        />
      </label>
      <p className="hint">
        The app reads every post from this RPC. It has no server of its own. Some public RPCs block
        the profile search. If the feed does not load, use a different RPC.
      </p>
      {!valid && <p className="field-error">Enter an http or https URL.</p>}
      <div className="row end">
        {current !== DEFAULT_RPC_URL && (
          <button type="button" className="button" onClick={() => apply(null)}>
            Use the default
          </button>
        )}
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button primary" disabled={!valid || url === current}>
          Save and reload
        </button>
      </div>
    </form>
  );
}
