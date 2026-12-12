import { useEffect, useMemo, useRef, useState } from "react";
import { unwrapOption, type Address } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import { useAction, useClient } from "@solana/react";
import { sendingClient, type AppClient } from "./client";
import type { Config } from "./generated";
import {
  describeError,
  fetchEchamberConfig,
  loadAuthorPosts,
  loadFeed,
  loadPost,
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

/** Returns the time now in Unix seconds. The value changes every `intervalMs`. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() / 1000), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/**
 * Copies a text to the clipboard. `copied` stays true for 1.5 seconds.
 * Without the Clipboard API (for example on plain HTTP), a prompt shows the text.
 */
export function useCopy() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = (text: string) => {
    if (!navigator.clipboard) {
      window.prompt("Copy this text:", text);
      return;
    }
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    });
  };
  return { copied, copy };
}

/**
 * Loads all posts of one author. The feed has only the newest posts of each author.
 * `posts` is null until the hook loads the posts of this author.
 */
export function useAuthorPosts(
  rpc: EchamberRpc,
  profile: ProfileEntry | undefined,
  refreshKey: unknown,
) {
  const load = useAction(async (_signal: AbortSignal, entry: ProfileEntry) => ({
    profile: entry.address,
    posts: await loadAuthorPosts(rpc, entry),
  }));
  useEffect(() => {
    if (profile) load.dispatch(profile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.address, refreshKey]);
  // The action keeps the data of the last profile. Do not show it for a different profile.
  const current = load.data && load.data.profile === profile?.address ? load.data.posts : null;
  return { posts: current, error: load.error ? describeError(load.error) : null };
}

/** A thread shows at most this number of parent posts above the selected post. */
const MAX_THREAD_DEPTH = 12;

type CachedPost = Post | null | "error";

/**
 * Returns the selected post and its parents, oldest first.
 * The hook takes posts from `known` (the feed) and loads the other posts from the RPC.
 */
export function useThread(rpc: EchamberRpc, focus: Address | null, known: Map<Address, Post>) {
  const [extra, setExtra] = useState<Map<Address, CachedPost>>(() => new Map());
  const extraRef = useRef(extra);
  extraRef.current = extra;

  const lookup = (post: Address): CachedPost | undefined =>
    known.get(post) ?? extra.get(post);

  const chain: Post[] = [];
  let missing: Address | null = null;
  let failed = false;
  let next = focus;
  while (next && chain.length < MAX_THREAD_DEPTH) {
    const post = lookup(next);
    if (post === undefined) {
      missing = next;
      break;
    }
    if (post === null || post === "error") {
      failed = post === "error";
      break;
    }
    chain.unshift(post);
    next = post.parent;
  }

  useEffect(() => {
    if (!missing) return;
    const target = missing;
    let cancelled = false;
    loadPost(rpc, target).then(
      (post) => !cancelled && setExtra((map) => new Map(map).set(target, post)),
      () => !cancelled && setExtra((map) => new Map(map).set(target, "error")),
    );
    return () => {
      cancelled = true;
    };
  }, [rpc, missing]);

  // After a refresh of the feed, load the other posts again. Their owner can change.
  useEffect(() => {
    const addresses = [...extraRef.current.keys()];
    if (addresses.length === 0) return;
    let cancelled = false;
    Promise.all(addresses.map((post) => loadPost(rpc, post).catch(() => "error" as const))).then(
      (posts) => {
        if (!cancelled) setExtra(new Map(addresses.map((post, i) => [post, posts[i]])));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [rpc, known]);

  const last = chain.at(-1);
  return {
    /** The parents of the selected post, oldest first. */
    parents: last && last.address === focus ? chain.slice(0, -1) : [],
    focused: last && last.address === focus ? last : null,
    /** True while the app loads the selected post or one of its parents. */
    loading: missing !== null,
    /** True if the selected post does not exist or the RPC failed. */
    notFound: focus !== null && chain.length === 0 && missing === null,
    failed,
  };
}
