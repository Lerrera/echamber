import {
  useConnect,
  useConnectedWallet,
  useDisconnect,
  useWallets,
  WalletReadyGate,
} from "@solana/kit-plugin-wallet/react";
import type { AppClient } from "../client";
import { shortAddress } from "../lib";

function WalletButtons({ client }: { client: AppClient }) {
  const wallets = useWallets(client);
  const connected = useConnectedWallet(client);
  const { dispatch: connect, isRunning } = useConnect(client);
  const { dispatch: disconnect } = useDisconnect(client);

  if (connected) {
    return (
      <div className="wallet">
        <span className="mono">{shortAddress(connected.account.address)}</span>
        <button className="secondary" onClick={() => disconnect()}>
          Disconnect
        </button>
      </div>
    );
  }
  if (wallets.length === 0) {
    return <span className="muted">No wallet found. Install a Solana wallet.</span>;
  }
  return (
    <div className="wallet">
      {wallets.map((wallet) => (
        <button key={wallet.name} disabled={isRunning} onClick={() => connect(wallet)}>
          Connect {wallet.name}
        </button>
      ))}
    </div>
  );
}

export function WalletBar({ client }: { client: AppClient }) {
  return (
    <WalletReadyGate client={client} fallback={<span className="muted">Looking for wallets…</span>}>
      <WalletButtons client={client} />
    </WalletReadyGate>
  );
}
