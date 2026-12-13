import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { unwrapOption, type Address } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import { useAction, useClient } from "@solana/react";
import { rpcBudget, sendingClient, type AppClient } from "./client";
import type { Config } from "./generated";
import {
  describeError,
  fetchForeverinkConfig,
  fetchOtterStatus,
  loadAuthorPosts,
  loadFeedPage,
  loadPost,
  loadPostsByAddress,
  loadProfiles,
  mergePosts,
  programHash,
  type FeedCursor,
  type ForeverinkClient,
  type ForeverinkRpc,
  type OtterStatus,
  type Post,
  type ProfileEntry,
} from "./lib";

export type ForeverinkData = {
  config: Config;
  profiles: ProfileEntry[];
  /** The loaded posts, newest first. */
  feed: Post[];
};

type FeedState = ForeverinkData & { cursor: FeedCursor; more: boolean };

/** The older feed pages that the user loaded after the first page. */
type OlderPages = { base: FeedState; posts: Post[]; cursor: FeedCursor; more: boolean };

/**
 * Loads the config, all profiles, and the first page of the feed. Call `refresh` after each
 * transaction. A page reads a fixed number of posts. `loadOlder` reads the next page.
 */
export function useForeverinkData(rpc: ForeverinkRpc, wallet: Address | null) {
  const load = useAction(async (_signal: AbortSignal): Promise<FeedState> => {
    const [config, profiles] = await Promise.all([fetchForeverinkConfig(rpc), loadProfiles(rpc)]);
    const page = await loadFeedPage(rpc, profiles);
    return { config, profiles, feed: page.posts, cursor: page.cursor, more: page.more };
  });
  const [older, setOlder] = useState<OlderPages | null>(null);
  const [olderLoading, setOlderLoading] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);

  // A refresh starts a new first page. The older pages of the last load do not apply to it.
  const base = load.data ?? null;
  const pages = older && older.base === base ? older : null;
  const data = useMemo<ForeverinkData | null>(
    () =>
      base && {
        config: base.config,
        profiles: base.profiles,
        feed: pages ? mergePosts(base.feed, pages.posts) : base.feed,
      },
    [base, pages],
  );
  const cursor = pages?.cursor ?? base?.cursor;
  const more = pages ? pages.more : (base?.more ?? false);

  const loadOlder = async () => {
    if (!base || !cursor || olderLoading) return;
    setOlderLoading(true);
    setOlderError(null);
    try {
      const page = await loadFeedPage(rpc, base.profiles, cursor);
      setOlder((current) => ({
        base,
        posts: [...(current?.base === base ? current.posts : []), ...page.posts],
        cursor: page.cursor,
        more: page.more,
      }));
    } catch (error) {
      setOlderError(describeError(error));
    } finally {
      setOlderLoading(false);
    }
  };

  useEffect(() => {
    load.dispatch();
    // The RPC does not change while the page is open. Load one time at start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const derived = useMemo(() => {
    const profiles = base?.profiles ?? [];
    const byAddress = new Map(profiles.map((profile) => [profile.address, profile]));
    const mine = wallet ? (profiles.find((p) => p.data.authority === wallet) ?? null) : null;
    const pending = wallet
      ? profiles.filter((p) => unwrapOption(p.data.pendingAuthority) === wallet)
      : [];
    return { byAddress, mine, pending };
  }, [base, wallet]);

  return {
    data,
    loading: load.isRunning,
    error: load.error ? describeError(load.error) : null,
    refresh: () => load.dispatch(),
    /** True while the feed has posts that it did not load yet. */
    more,
    loadOlder,
    olderLoading,
    olderError,
    ...derived,
  };
}

/**
 * The state of the last transaction. `source` names the control that started it.
 * The `TxNote` with the same `source` shows the state next to that control.
 */
export type TxStatus =
  | { state: "idle" }
  | { state: "pending"; source: string; label: string; wallet: boolean }
  | { state: "done"; source: string; label: string; id: number }
  | { state: "failed"; source: string; message: string; id: number };

/** A "done" message goes away after this time. Errors stay until the user closes them. */
const DONE_MS = 3500;

/**
 * Runs one transaction at a time with the connected wallet.
 * The hook picks the newest transaction format that the wallet can sign.
 */
export function useTransaction(onDone: () => void) {
  const client = useClient<AppClient>();
  const connected = useConnectedWallet(client);
  const [status, setStatus] = useState<TxStatus>({ state: "idle" });
  const counter = useRef(0);

  const doneId = status.state === "done" ? status.id : null;
  useEffect(() => {
    if (doneId === null) return;
    const timer = setTimeout(
      () =>
        setStatus((current) =>
          current.state === "done" && current.id === doneId ? { state: "idle" } : current,
        ),
      DONE_MS,
    );
    return () => clearTimeout(timer);
  }, [doneId]);

  /**
   * `source` names the control that starts the transaction. Its `TxNote` shows the state.
   * `labels.pending` shows while the wallet signs and the network confirms.
   * `labels.done` shows after success. Returns the result of `send`, or `undefined` after a failure.
   * `send` can call `step` to show a step before the wallet, for example an upload.
   * The pending label comes back when `step` gets `null`.
   */
  async function run<T>(
    source: string,
    labels: { pending: string; done: string },
    send: (client: ForeverinkClient, step: (label: string | null) => void) => Promise<T>,
  ): Promise<T | undefined> {
    const step = (label: string | null) =>
      setStatus(
        label === null
          ? { state: "pending", source, label: labels.pending, wallet: true }
          : { state: "pending", source, label, wallet: false },
      );
    step(null);
    try {
      const result = await send(sendingClient(connected?.supportedTransactionVersions), step);
      setStatus({ state: "done", source, label: labels.done, id: ++counter.current });
      onDone();
      return result;
    } catch (error) {
      setStatus({ state: "failed", source, message: describeError(error), id: ++counter.current });
      return undefined;
    }
  }

  return {
    run,
    status,
    pending: status.state === "pending",
    dismiss: () => setStatus({ state: "idle" }),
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
  rpc: ForeverinkRpc,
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
  const posts = load.data && load.data.profile === profile?.address ? load.data.posts : null;
  return { posts, error: load.error ? describeError(load.error) : null };
}

/** The rent-exempt minimum of each account size. The value does not change while the page is open. */
const rentCache = new WeakMap<ForeverinkRpc, Map<bigint, Promise<bigint>>>();

function rentFor(rpc: ForeverinkRpc, size: bigint): Promise<bigint> {
  let sizes = rentCache.get(rpc);
  if (!sizes) rentCache.set(rpc, (sizes = new Map()));
  let rent = sizes.get(size);
  if (!rent) {
    rent = rpc
      .getMinimumBalanceForRentExemption(size)
      .send()
      .then((value) => BigInt(value));
    // Do not keep a failure. The next call asks again.
    rent.catch(() => sizes.delete(size));
    sizes.set(size, rent);
  }
  return rent;
}

/** The earnings of a profile (resale royalties): its balance above the rent-exempt minimum. */
export function useEarnings(rpc: ForeverinkRpc, profile: Address, refreshKey: unknown) {
  const load = useAction(async () => {
    const info = await rpc.getAccountInfo(profile, { encoding: "base64" }).send();
    if (!info.value) return 0n;
    const size = BigInt(atob(info.value.data[0]).length);
    const rent = await rentFor(rpc, size);
    const earnings = info.value.lamports - rent;
    return earnings > 0n ? earnings : 0n;
  });
  useEffect(() => {
    load.dispatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, refreshKey]);
  return load.data ?? null;
}

export type BuildCheck = {
  /** The hash of the program on-chain, as this browser calculates it. Null after a failure. */
  chainHash: string | null;
  /** The OtterSec status. Null if the network has no OtterSec server. "error" after a failure. */
  otter: OtterStatus | null | "error";
};

/**
 * Checks the verified build of a program: it reads the program from the RPC and calculates its
 * hash, and it asks OtterSec for the hash of its build. The two requests run at the same time.
 */
export function useBuildCheck(rpc: ForeverinkRpc, program: Address, network: string) {
  const load = useAction(async (): Promise<BuildCheck> => {
    const [chain, otter] = await Promise.allSettled([
      programHash(rpc, program),
      fetchOtterStatus(network, program),
    ]);
    return {
      chainHash: chain.status === "fulfilled" ? chain.value : null,
      otter: otter.status === "fulfilled" ? otter.value : "error",
    };
  });
  useEffect(() => {
    load.dispatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program, network]);
  return load.data ?? null;
}

/** A thread shows at most this number of parent posts above the selected post. */
const MAX_THREAD_DEPTH = 12;

type CachedPost = Post | null | "error";

/**
 * Returns the selected post and its parents, oldest first.
 * The hook takes posts from `known` (the feed) and loads the other posts from the RPC.
 * When `refreshKey` changes, the hook loads the other posts again, in one request.
 */
export function useThread(
  rpc: ForeverinkRpc,
  focus: Address | null,
  known: Map<Address, Post>,
  refreshKey: unknown,
) {
  const [extra, setExtra] = useState<Map<Address, CachedPost>>(() => new Map());
  const extraRef = useRef(extra);
  extraRef.current = extra;

  const chain: Post[] = [];
  let missing: Address | null = null;
  let failed = false;
  let next = focus;
  while (next && chain.length < MAX_THREAD_DEPTH) {
    const post = known.get(next) ?? extra.get(next);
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

  // After a refresh, load the other posts again. Their owner can change.
  const firstKey = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey === firstKey.current) return;
    const addresses = [...extraRef.current.keys()];
    if (addresses.length === 0) return;
    let cancelled = false;
    loadPostsByAddress(rpc, addresses).then(
      (posts) => {
        if (!cancelled) setExtra(new Map(addresses.map((post) => [post, posts.get(post) ?? null])));
      },
      () => {
        if (!cancelled) setExtra(new Map(addresses.map((post) => [post, "error" as const])));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [rpc, refreshKey]);

  const last = chain.at(-1);
  const found = last && last.address === focus;
  return {
    /** The parents of the selected post, oldest first. */
    parents: found ? chain.slice(0, -1) : [],
    focused: found ? last : null,
    /** True while the app loads the selected post or one of its parents. */
    loading: missing !== null,
    /** True if the selected post does not exist. */
    notFound: focus !== null && chain.length === 0 && missing === null && !failed,
    failed,
  };
}

/**
 * A choice (on or off) that the browser keeps in localStorage. Without localStorage (for example,
 * in some private windows), the choice stays only until the page closes.
 */
export function useStoredFlag(key: string, initial: boolean): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initial : stored === "1";
    } catch {
      return initial;
    }
  });
  const update = (next: boolean) => {
    setValue(next);
    try {
      localStorage.setItem(key, next ? "1" : "0");
    } catch {
      // Keep the choice in memory only.
    }
  };
  return [value, update];
}

/**
 * True while an RPC request waits for the limits of the RPC longer than a short time.
 * See `app/src/lib/rpc-budget.ts`.
 */
export function useRpcWaiting(): boolean {
  return useSyncExternalStore(rpcBudget.subscribe, rpcBudget.isWaiting);
}
