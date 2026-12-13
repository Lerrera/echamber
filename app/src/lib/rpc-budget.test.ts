// Tests of the RPC limiter with a fake transport and short windows.
// Run: npm test (in app/)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SolanaError,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  type RpcTransport,
} from "@solana/kit";
import { limitTransport, RATE_LIMIT_MESSAGE, type RpcLimits } from "./rpc-budget";

const LIMITS: RpcLimits = {
  windowMs: 200,
  maxTotal: 8,
  maxPerMethod: 3,
  maxInFlight: 2,
  pauseMs: 100,
  retries: 2,
  noticeMs: 50,
};
/** The timers of Node can fire a little early or late. */
const TOLERANCE_MS = 15;

type Call = { method: string; time: number };

/** A fake transport. It answers after `delayMs`, or throws what `fail` returns for the call number. */
function fakeTransport(options: { delayMs?: number; fail?: (call: number) => unknown } = {}) {
  const calls: Call[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const transport = (async (config: { payload: unknown; signal?: AbortSignal }) => {
    const method = (config.payload as { method: string }).method;
    calls.push({ method, time: performance.now() });
    const index = calls.length;
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    try {
      await new Promise((done) => setTimeout(done, options.delayMs ?? 5));
      const error = options.fail?.(index);
      if (error) throw error;
      return { jsonrpc: "2.0", id: index, result: method };
    } finally {
      inFlight--;
    }
  }) as RpcTransport;
  return { transport, calls, maxInFlight: () => maxInFlight };
}

function request(method: string, signal?: AbortSignal) {
  return { payload: { jsonrpc: "2.0", id: 1, method, params: [] }, signal };
}

function tooManyRequests() {
  return new SolanaError(SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR, {
    headers: new Headers(),
    message: "Too Many Requests",
    statusCode: 429,
  });
}

test("a burst stays inside the window, method, and in-flight limits", async () => {
  const fake = fakeTransport();
  const { transport } = limitTransport(fake.transport, LIMITS);
  const methods = ["getMultipleAccounts", "getAccountInfo", "getProgramAccounts"];
  const results = await Promise.all(
    Array.from({ length: 30 }, (_, i) => transport(request(methods[i % methods.length]))),
  );
  assert.equal(results.length, 30);
  assert.equal(fake.calls.length, 30);
  assert.ok(fake.maxInFlight() <= LIMITS.maxInFlight, `in flight: ${fake.maxInFlight()}`);
  for (const first of fake.calls) {
    const window = fake.calls.filter(
      (call) => call.time >= first.time && call.time < first.time + LIMITS.windowMs - TOLERANCE_MS,
    );
    assert.ok(window.length <= LIMITS.maxTotal, `total in one window: ${window.length}`);
    for (const method of methods) {
      const count = window.filter((call) => call.method === method).length;
      assert.ok(count <= LIMITS.maxPerMethod, `${method} in one window: ${count}`);
    }
  }
});

test("a method at its limit does not stop other methods", async () => {
  const fake = fakeTransport();
  const { transport } = limitTransport(fake.transport, { ...LIMITS, maxInFlight: 8 });
  const started = performance.now();
  const busy = Array.from({ length: 4 }, () => transport(request("getMultipleAccounts")));
  await transport(request("getAccountInfo"));
  // The fourth getMultipleAccounts waits for the next window. getAccountInfo does not wait.
  assert.ok(performance.now() - started < LIMITS.windowMs / 2);
  await Promise.all(busy);
});

test("after HTTP 429, all requests pause, then the request tries again", async () => {
  const fake = fakeTransport({ fail: (call) => (call === 1 ? tooManyRequests() : null) });
  const { transport } = limitTransport(fake.transport, LIMITS);
  const first = transport(request("getAccountInfo"));
  await new Promise((done) => setTimeout(done, 20));
  // This request comes during the pause. It waits too, although its method is different.
  const second = transport(request("getProgramAccounts"));
  await Promise.all([first, second]);
  assert.equal(fake.calls.length, 3);
  const failedAt = fake.calls[0].time;
  for (const call of fake.calls.slice(1)) {
    assert.ok(call.time - failedAt >= LIMITS.pauseMs - TOLERANCE_MS, "a request did not wait");
  }
});

test("after too many HTTP 429 answers, the request fails with a clear message", async () => {
  const fake = fakeTransport({ fail: () => tooManyRequests() });
  const { transport } = limitTransport(fake.transport, LIMITS);
  await assert.rejects(transport(request("getAccountInfo")), (error: Error) => {
    assert.equal(error.message, RATE_LIMIT_MESSAGE);
    return true;
  });
  assert.equal(fake.calls.length, LIMITS.retries + 1);
});

test("other errors pass through at once", async () => {
  const fake = fakeTransport({ fail: () => new Error("offline") });
  const { transport } = limitTransport(fake.transport, LIMITS);
  await assert.rejects(transport(request("getAccountInfo")), /offline/);
  assert.equal(fake.calls.length, 1);
});

test("an aborted request leaves the queue, and the wait note follows the queue", async () => {
  const fake = fakeTransport({ delayMs: 150 });
  const budget = limitTransport(fake.transport, LIMITS);
  const changes: boolean[] = [];
  budget.subscribe(() => changes.push(budget.isWaiting()));

  const running = [budget.transport(request("a")), budget.transport(request("b"))];
  const controller = new AbortController();
  const queued = budget.transport(request("c", controller.signal));
  await new Promise((done) => setTimeout(done, LIMITS.noticeMs + 30));
  assert.equal(budget.isWaiting(), true);

  controller.abort(new Error("aborted"));
  await assert.rejects(queued, /aborted/);
  assert.equal(budget.isWaiting(), false);
  await Promise.all(running);
  assert.deepEqual(
    fake.calls.map((call) => call.method),
    ["a", "b"],
  );
  assert.deepEqual(changes, [true, false]);
});
