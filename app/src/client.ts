// The Kit clients of the app. The connected wallet is the payer and the identity.
import { createClient } from "@solana/kit";
import { solanaRpc } from "@solana/kit-plugin-rpc";
import { walletSigner } from "@solana/kit-plugin-wallet";
import { CHAIN, getRpcUrl } from "./config";

export const rpcUrl = getRpcUrl();

const walletClient = createClient().use(walletSigner({ chain: CHAIN }));

/** The main client. It sends v1 transactions. */
export const client = walletClient.use(solanaRpc({ rpcUrl, transactionConfig: { version: 1 } }));

// Clients are immutable, so these clients share the wallet connection with `client`.
// All foreverink transactions fit in 1232 bytes. Thus, older formats work for older wallets.
const v0Client = walletClient.use(solanaRpc({ rpcUrl, transactionConfig: { version: 0 } }));
const legacyClient = walletClient.use(
  solanaRpc({ rpcUrl, transactionConfig: { version: "legacy" } }),
);

export type AppClient = typeof client;

/** Returns the newest client format that the connected wallet can sign. */
export function sendingClient(versions: ReadonlySet<"legacy" | 0 | 1> | undefined) {
  if (versions?.has(1)) return client;
  if (versions?.has(0)) return v0Client;
  return legacyClient;
}
