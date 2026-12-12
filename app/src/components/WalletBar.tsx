import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useWallets,
  WalletReadyGate,
} from "@solana/kit-plugin-wallet/react";
import type { Address } from "@solana/kit";
import type { AppClient } from "../client";
import { explorerAddressUrl } from "../explorer";
import { useCopy } from "../hooks";
import { shortAddress } from "../lib";
import { profileHref } from "../route";
import { Avatar } from "./Avatar";
import { CheckIcon, CopyIcon, ExternalIcon, LogoutIcon, UserIcon, WalletIcon } from "./icons";
import { Menu } from "./Menu";

type WalletBarProps = {
  client: AppClient;
  /** The profile of the connected wallet, if it has one. */
  profile?: Address | null;
};

function WalletButtons({ client, profile }: WalletBarProps) {
  const wallets = useWallets(client);
  const connected = useConnectedWallet(client);
  const { dispatch: connect, isRunning } = useConnect(client);
  const { dispatch: disconnect } = useDisconnect(client);
  const { copied, copy } = useCopy();

  if (connected) {
    const address = connected.account.address;
    return (
      <Menu
        label="Wallet menu"
        triggerClassName="wallet-pill"
        trigger={
          <>
            <Avatar seed={address} size={22} />
            <span className="mono">{shortAddress(address)}</span>
          </>
        }
      >
        {(close) => (
          <>
            <div className="menu-header">
              <span className="small muted">Connected with {connected.wallet.name}</span>
              <span className="mono small">{shortAddress(address)}</span>
            </div>
            {profile && (
              <a role="menuitem" href={profileHref(profile)} onClick={close}>
                <UserIcon /> Your profile
              </a>
            )}
            <button type="button" role="menuitem" onClick={() => copy(address)}>
              {copied ? <CheckIcon /> : <CopyIcon />} {copied ? "Copied" : "Copy address"}
            </button>
            <a
              role="menuitem"
              href={explorerAddressUrl(address)}
              target="_blank"
              rel="noreferrer"
              onClick={close}
            >
              <ExternalIcon /> View in Explorer
            </a>
            <button
              type="button"
              role="menuitem"
              className="danger-text"
              onClick={() => {
                close();
                disconnect();
              }}
            >
              <LogoutIcon /> Disconnect
            </button>
          </>
        )}
      </Menu>
    );
  }

  if (wallets.length === 0) {
    return (
      <a
        className="button secondary"
        href="https://solana.com/solana-wallets"
        target="_blank"
        rel="noreferrer"
      >
        <WalletIcon /> Get a wallet
      </a>
    );
  }

  return (
    <Menu
      label="Connect a wallet"
      triggerClassName="button primary"
      trigger={
        <>
          <WalletIcon /> {isRunning ? "Connecting…" : "Connect wallet"}
        </>
      }
    >
      {(close) => (
        <>
          <div className="menu-header">
            <span className="small muted">Select a wallet</span>
          </div>
          {wallets.map((wallet) => (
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
          ))}
        </>
      )}
    </Menu>
  );
}

export function WalletBar(props: WalletBarProps) {
  return (
    <WalletReadyGate client={props.client} fallback={<span className="skeleton pill" />}>
      <WalletButtons {...props} />
    </WalletReadyGate>
  );
}
