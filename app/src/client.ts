// The Kit clients of the app. The connected wallet is the payer and the identity.
import {
  createClient,
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  createSolanaRpcSubscriptions,
  extendClient,
} from "@solana/kit";
import {
  rpcGetMinimumBalance,
  rpcTransactionPlanner,
  rpcTransactionPlanSendingExecutor,
  rpcTransactionPlanSigningExecutor,
} from "@solana/kit-plugin-rpc";
import { walletSigner } from "@solana/kit-plugin-wallet";
import { CHAIN, getRpcUrl } from "./config";
import { limitTransport } from "./lib/rpc-budget";

export const rpcUrl = getRpcUrl();

/** The local validator has its websocket on the next port. Other RPCs use the same address. */
function subscriptionsUrl(url: string): string {
  const local: Record<string, string> = {
    "http://127.0.0.1:8899": "ws://127.0.0.1:8900",
    "http://localhost:8899": "ws://localhost:8900",
  };
  return local[url] ?? url.replace(/^http/, "ws");
}

/**
 * All RPC requests of the app go through this budget, so that the app stays inside the limits
 * of a free public RPC. The UI reads `rpcBudget.isWaiting()` to tell the user about a wait.
 */
export const rpcBudget = limitTransport(createDefaultRpcTransport({ url: rpcUrl }));
const rpc = createSolanaRpcFromTransport(rpcBudget.transport);
const rpcSubscriptions = createSolanaRpcSubscriptions(subscriptionsUrl(rpcUrl));

const walletClient = createClient()
  .use(walletSigner({ chain: CHAIN }))
  .use((client) => extendClient(client, { rpc, rpcSubscriptions }));

// `solanaRpc()` from @solana/kit-plugin-rpc makes its own RPC and cannot take a transport.
// Thus, this function installs the same plugins on the shared RPC.
function sendingWith(version: 1 | 0 | "legacy") {
  return walletClient
    .use(rpcGetMinimumBalance())
    .use(rpcTransactionPlanner({ version }))
    .use(rpcTransactionPlanSigningExecutor())
    .use(rpcTransactionPlanSendingExecutor());
}

/** The main client. It sends v1 transactions. */
export const client = sendingWith(1);

// Clients are immutable, so these clients share the wallet connection and the RPC with `client`.
// All foreverink transactions fit in 1232 bytes. Thus, older formats work for older wallets.
const v0Client = sendingWith(0);
const legacyClient = sendingWith("legacy");

export type AppClient = typeof client;

/** Returns the newest client format that the connected wallet can sign. */
export function sendingClient(versions: ReadonlySet<"legacy" | 0 | 1> | undefined) {
  if (versions?.has(1)) return client;
  if (versions?.has(0)) return v0Client;
  return legacyClient;
}
