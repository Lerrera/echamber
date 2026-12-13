// Keeps the requests of the app inside the limits of a free public RPC.
// The public Solana endpoints count the requests of each IP address in a 10-second window,
// in total and for each method. The server does not expose its rate-limit headers to browsers.
// Thus, the limits here are fixed values below the documented limits.
// A request that does not fit waits in a queue. After an HTTP 429, all requests wait.
import {
  isSolanaError,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  type RpcTransport,
} from "@solana/kit";

export type RpcLimits = {
  /** The length of the window, in milliseconds. */
  windowMs: number;
  /** The maximum number of requests in one window, for all methods together. */
  maxTotal: number;
  /** The maximum number of requests in one window for one method. */
  maxPerMethod: number;
  /** The maximum number of requests that wait for a response at the same time. */
  maxInFlight: number;
  /** The pause after an HTTP 429, if the browser cannot read the `Retry-After` header. */
  pauseMs: number;
  /** The number of new tries after an HTTP 429. */
  retries: number;
  /** `isWaiting()` becomes true when a request waits longer than this time. */
  noticeMs: number;
};

/**
 * Limits for the public Solana endpoints. The docs give 100 requests per 10 seconds for each IP,
 * and 40 per 10 seconds for one method. These values stay below that, so that the wallet and
 * other tabs keep a part of the limit. After the limit, the endpoints answer with HTTP 429 and
 * `Retry-After: 10`.
 */
export const PUBLIC_RPC_LIMITS: RpcLimits = {
  windowMs: 10_000,
  maxTotal: 80,
  maxPerMethod: 30,
  maxInFlight: 4,
  pauseMs: 10_000,
  retries: 2,
  noticeMs: 1_000,
};

export const RATE_LIMIT_MESSAGE =
  "The RPC refuses more requests now (HTTP 429). Wait a moment, or use your own RPC in the settings.";

export type RpcBudget = {
  /** A transport for `createSolanaRpcFromTransport`. */
  transport: RpcTransport;
  /** True while a request waits longer than `noticeMs`. */
  isWaiting(): boolean;
  /** Calls `listener` when `isWaiting()` changes. Returns a function that removes the listener. */
  subscribe(listener: () => void): () => void;
};

type Waiter = { method: string; since: number; start: () => void };

function methodOf(payload: unknown): string {
  if (typeof payload === "object" && payload !== null && "method" in payload) {
    const { method } = payload as { method: unknown };
    if (typeof method === "string") return method;
  }
  return "unknown";
}

/** Returns the pause after an HTTP 429 in milliseconds, or null for all other errors. */
function rateLimitPause(error: unknown, fallbackMs: number): number | null {
  if (!isSolanaError(error, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR)) return null;
  if (error.context.statusCode !== 429) return null;
  // Browsers can read the header only if the server exposes it. The public endpoints do not.
  const seconds = Number(error.context.headers?.get?.("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : fallbackMs;
}

/**
 * Wraps a transport. Each request waits until it fits in the limits.
 * `now` gives the time in milliseconds. Tests can replace it.
 */
export function limitTransport(
  base: RpcTransport,
  limits: RpcLimits = PUBLIC_RPC_LIMITS,
  now: () => number = () => performance.now(),
): RpcBudget {
  /** The start times of the requests in the current window, oldest first. */
  const starts: { time: number; method: string }[] = [];
  /** The requests that wait, in the order of arrival. */
  const queue: Waiter[] = [];
  const listeners = new Set<() => void>();
  let inFlight = 0;
  let pausedUntil = 0;
  let waiting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function setWaiting(value: boolean) {
    if (value === waiting) return;
    waiting = value;
    for (const listener of listeners) listener();
  }

  function fits(method: string, time: number): boolean {
    if (time < pausedUntil) return false;
    if (inFlight >= limits.maxInFlight || starts.length >= limits.maxTotal) return false;
    let count = 0;
    for (const start of starts) if (start.method === method) count++;
    return count < limits.maxPerMethod;
  }

  /** Starts the waiting requests that fit, oldest first. Then sets a timer for the next check. */
  function pump() {
    clearTimeout(timer);
    timer = undefined;
    const time = now();
    while (starts.length > 0 && time - starts[0].time >= limits.windowMs) starts.shift();
    // A request of a different method can pass a request whose method is at its limit.
    for (let i = 0; i < queue.length; ) {
      const waiter = queue[i];
      if (!fits(waiter.method, time)) {
        i++;
        continue;
      }
      queue.splice(i, 1);
      starts.push({ time, method: waiter.method });
      inFlight++;
      waiter.start();
    }
    if (queue.length === 0) {
      setWaiting(false);
      return;
    }
    const oldest = queue[0].since;
    setWaiting(time - oldest >= limits.noticeMs);
    // The next time that a request can fit. Each response also calls pump().
    let next = Infinity;
    if (time < pausedUntil) next = pausedUntil;
    else if (starts.length > 0) next = starts[0].time + limits.windowMs;
    if (!waiting) next = Math.min(next, oldest + limits.noticeMs);
    if (next !== Infinity) timer = setTimeout(pump, Math.max(0, next - time));
  }

  function acquire(method: string, signal: AbortSignal | undefined): Promise<void> {
    if (signal?.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        const index = queue.indexOf(waiter);
        if (index >= 0) queue.splice(index, 1);
        pump();
        reject(signal?.reason);
      };
      const waiter: Waiter = {
        method,
        since: now(),
        start: () => {
          signal?.removeEventListener("abort", onAbort);
          resolve();
        },
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      queue.push(waiter);
      pump();
    });
  }

  const transport = (async (config: Parameters<RpcTransport>[0]) => {
    const method = methodOf(config.payload);
    for (let attempt = 0; ; attempt++) {
      await acquire(method, config.signal);
      try {
        return await base(config);
      } catch (error) {
        const pause = rateLimitPause(error, limits.pauseMs);
        if (pause === null) throw error;
        // The limit is for the IP address. Thus, all requests wait, not only this one.
        pausedUntil = Math.max(pausedUntil, now() + pause);
        if (attempt >= limits.retries) throw new Error(RATE_LIMIT_MESSAGE, { cause: error });
      } finally {
        inFlight--;
        pump();
      }
    }
  }) as RpcTransport;

  return {
    transport,
    isWaiting: () => waiting,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
