import { useEffect, useMemo } from "react";
import { unwrapOption, type Address } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import { useAction, useClient } from "@solana/react";
import { sendingClient, type AppClient } from "./client";
import type { Config } from "./generated";
import {
  describeError,
  fetchEchamberConfig,
  loadFeed,
  loadProfiles,
  type EchamberClient,
  type EchamberRpc,
  type Post,
  type ProfileEntry,
} from "./lib";

export type EchamberData = {
  config: Config;
  profiles: ProfileEntry[];
  feed: Post[];
};

/** Loads the config, all profiles, and the feed. Call `refresh` after each transaction. */
export function useEchamberData(rpc: EchamberRpc, wallet: Address | null) {
  const load = useAction(async (_signal: AbortSignal): Promise<EchamberData> => {
    const [config, profiles] = await Promise.all([fetchEchamberConfig(rpc), loadProfiles(rpc)]);
    const feed = await loadFeed(rpc, profiles);
    return { config, profiles, feed };
  });

  useEffect(() => {
    load.dispatch();
    // The RPC does not change while the page is open. Load once on start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const derived = useMemo(() => {
    const profiles = load.data?.profiles ?? [];
    const byAddress = new Map(profiles.map((profile) => [profile.address, profile]));
    const mine = wallet ? (profiles.find((p) => p.data.authority === wallet) ?? null) : null;
    const pending = wallet
      ? profiles.filter((p) => unwrapOption(p.data.pendingAuthority) === wallet)
      : [];
    return { byAddress, mine, pending };
  }, [load.data, wallet]);

  return {
    data: load.data ?? null,
    loading: load.isRunning,
    error: load.error ? describeError(load.error) : null,
    refresh: () => load.dispatch(),
    ...derived,
  };
}

/**
 * Runs one transaction at a time with the connected wallet.
 * The hook picks the newest transaction format that the wallet can sign.
 */
export function useTransaction(onDone: () => void) {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const action = useAction(
    async (
      _signal: AbortSignal,
      label: string,
      run: (client: EchamberClient) => Promise<unknown>,
    ) => {
      await run(sendingClient(connected?.supportedTransactionVersions));
      onDone();
      return label;
    },
  );
  return {
    run: (label: string, run: (client: EchamberClient) => Promise<unknown>) =>
      action.dispatch(label, run),
    pending: action.isRunning,
    error: action.error ? describeError(action.error) : null,
    done: action.isRunning ? null : (action.data ?? null),
  };
}

export type TransactionRunner = ReturnType<typeof useTransaction>;
