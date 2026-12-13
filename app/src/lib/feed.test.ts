// Tests of the feed plan: a page reads a fixed number of posts for any number of profiles.
// Run: npm test (in app/)
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Address } from "@solana/kit";
import { planFeed, type FeedCursor, type ProfileEntry } from "./feed";

function profile(name: string, postCount: number): ProfileEntry {
  return { address: name as Address, data: { postCount: BigInt(postCount) } } as ProfileEntry;
}

function key(ref: { profile: Address; index: bigint }) {
  return `${ref.profile}/${ref.index}`;
}

test("a few profiles: the newest 20 posts of each", () => {
  const plan = planFeed([profile("a", 50), profile("b", 5), profile("c", 0)]);
  assert.equal(plan.refs.length, 25);
  assert.deepEqual(
    plan.refs.filter((ref) => ref.profile === "a").map((ref) => ref.index),
    Array.from({ length: 20 }, (_, i) => BigInt(49 - i)),
  );
  assert.equal(plan.cursor.get("a" as Address), 30n);
  assert.equal(plan.cursor.get("b" as Address), 0n);
  assert.equal(plan.more, true);
});

test("the next page continues where the last page stopped", () => {
  const profiles = [profile("a", 50), profile("b", 5)];
  const first = planFeed(profiles);
  const second = planFeed(profiles, first.cursor);
  assert.deepEqual(
    second.refs.map((ref) => ref.index),
    Array.from({ length: 20 }, (_, i) => BigInt(29 - i)),
  );
  const third = planFeed(profiles, second.cursor);
  assert.equal(third.refs.length, 10);
  assert.equal(third.more, false);
  assert.equal(planFeed(profiles, third.cursor).refs.length, 0);
});

test("5,000 profiles: at most 1,000 posts, the profiles with the most posts first", () => {
  const profiles = Array.from({ length: 5000 }, (_, i) => profile(`p${i}`, (i % 40) + 1));
  const plan = planFeed(profiles);
  assert.equal(plan.refs.length, 1000);
  // One post for each profile, because the budget is smaller than the number of profiles.
  assert.equal(new Set(plan.refs.map((ref) => ref.profile)).size, 1000);
  // No profile outside the page has more posts than a profile in the page.
  const chosen = new Set(plan.refs.map((ref) => ref.profile));
  const counts = (inPage: boolean) =>
    profiles
      .filter((entry) => chosen.has(entry.address) === inPage)
      .map((entry) => Number(entry.data.postCount));
  assert.ok(Math.min(...counts(true)) >= Math.max(...counts(false)), "a smaller profile came first");
  assert.equal(plan.more, true);

  // All pages together read each post one time.
  const seen = new Set(plan.refs.map(key));
  let cursor: FeedCursor = plan.cursor;
  for (let page = 0; page < 200; page++) {
    const next = planFeed(profiles, cursor);
    assert.ok(next.refs.length <= 1000);
    for (const ref of next.refs) {
      assert.ok(!seen.has(key(ref)), `read two times: ${key(ref)}`);
      seen.add(key(ref));
    }
    cursor = next.cursor;
    if (!next.more) break;
  }
  const total = profiles.reduce((sum, entry) => sum + Number(entry.data.postCount), 0);
  assert.equal(seen.size, total);
});

test("a smaller budget gives fewer posts", () => {
  const plan = planFeed([profile("a", 500), profile("b", 500)], new Map(), {
    maxRequests: 1,
    perProfile: 200,
  });
  assert.equal(plan.refs.length, 100);
  assert.equal(plan.refs.filter((ref) => ref.profile === "a").length, 50);
});
