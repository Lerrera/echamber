// Reads profiles and posts directly from any Solana RPC. No indexer or DAS API is necessary.
// 1. getProgramAccounts finds all profiles.
// 2. Each post address is PDA(["post", profile, index]), so the app derives the addresses.
// 3. getMultipleAccounts loads the posts, and the app decodes the Core assets.
import {
  getBase58Decoder,
  getBase64Encoder,
  isAddress,
  type Address,
  type Base58EncodedBytes,
  type Rpc,
  type SolanaRpcApi,
} from "@solana/kit";
import {
  FOREVERINK_PROGRAM_ADDRESS,
  PROFILE_DISCRIMINATOR,
  fetchConfig,
  getProfileDecoder,
  type Config,
  type Profile,
} from "../generated";
import { collectionAddress, configAddress, postAddress } from "./addresses";
import { decodeCoreAsset } from "./core";

export type ForeverinkRpc = Rpc<SolanaRpcApi>;

export type ProfileEntry = { address: Address; data: Profile };

export type Post = {
  address: Address;
  authorProfile: Address;
  index: bigint;
  text: string;
  createdAt: number;
  parent: Address | null;
  owner: Address;
};

/** Byte offsets in the Profile account, after the 8-byte discriminator. */
const PROFILE_AUTHORITY_OFFSET = 40n;
const PROFILE_PENDING_TAG_OFFSET = 72n;
const PROFILE_PENDING_AUTHORITY_OFFSET = 73n;
/** getMultipleAccounts accepts at most 100 addresses in one request. */
const MAX_ACCOUNTS_PER_REQUEST = 100;

const base58 = getBase58Decoder();
const base64 = getBase64Encoder();

function memcmp(offset: bigint, bytes: string) {
  return { memcmp: { offset, bytes: bytes as Base58EncodedBytes, encoding: "base58" as const } };
}

export async function fetchForeverinkConfig(rpc: ForeverinkRpc): Promise<Config> {
  return (await fetchConfig(rpc, await configAddress())).data;
}

async function findProfiles(
  rpc: ForeverinkRpc,
  extraFilters: ReturnType<typeof memcmp>[] = [],
): Promise<ProfileEntry[]> {
  const accounts = await rpc
    .getProgramAccounts(FOREVERINK_PROGRAM_ADDRESS, {
      encoding: "base64",
      filters: [memcmp(0n, base58.decode(PROFILE_DISCRIMINATOR)), ...extraFilters],
    })
    .send();
  const decoder = getProfileDecoder();
  return accounts.map(({ pubkey, account }) => ({
    address: pubkey,
    data: decoder.decode(base64.encode(account.data[0])),
  }));
}

export async function loadProfiles(rpc: ForeverinkRpc): Promise<ProfileEntry[]> {
  return findProfiles(rpc);
}

/** Finds the profile that the wallet controls now. */
export async function findProfileByAuthority(
  rpc: ForeverinkRpc,
  wallet: Address,
): Promise<ProfileEntry | null> {
  const [profile] = await findProfiles(rpc, [memcmp(PROFILE_AUTHORITY_OFFSET, wallet)]);
  return profile ?? null;
}

/** Finds the profiles that propose the wallet as their new authority. */
export async function findPendingProfiles(
  rpc: ForeverinkRpc,
  wallet: Address,
): Promise<ProfileEntry[]> {
  return findProfiles(rpc, [
    // Option tag 1 means `Some`.
    memcmp(PROFILE_PENDING_TAG_OFFSET, base58.decode(new Uint8Array([1]))),
    memcmp(PROFILE_PENDING_AUTHORITY_OFFSET, wallet),
  ]);
}

export type PostRef = { profile: Address; index: bigint };

type EncodedAccount = { data: readonly [string, string]; owner: Address; lamports: bigint };

/**
 * Reads accounts with getMultipleAccounts, 100 addresses in each request. The requests run at the
 * same time. The RPC transport of the app keeps them inside the limits of the RPC.
 */
async function fetchAccounts(
  rpc: ForeverinkRpc,
  addresses: Address[],
): Promise<(EncodedAccount | null)[]> {
  const chunks: Address[][] = [];
  for (let start = 0; start < addresses.length; start += MAX_ACCOUNTS_PER_REQUEST) {
    chunks.push(addresses.slice(start, start + MAX_ACCOUNTS_PER_REQUEST));
  }
  const results = await Promise.all(
    chunks.map((chunk) => rpc.getMultipleAccounts(chunk, { encoding: "base64" }).send()),
  );
  return results.flatMap((result) => result.value);
}

/** Decodes a post. Do not trust on-chain data: accept only assets in the foreverink collection. */
function decodePost(address: Address, account: EncodedAccount | null, collection: Address) {
  if (!account) return null;
  const asset = decodeCoreAsset({
    address,
    data: base64.encode(account.data[0]) as Uint8Array,
    owner: account.owner,
    lamports: account.lamports,
  });
  return asset && asset.collection === collection ? asset : null;
}

function toPost(
  address: Address,
  asset: NonNullable<ReturnType<typeof decodePost>>,
  authorProfile: Address,
  index: bigint,
): Post {
  return {
    address,
    authorProfile,
    index,
    text: asset.attributes.text ?? "",
    createdAt: Number(asset.attributes.created_at ?? 0),
    parent: (asset.attributes.parent as Address | undefined) ?? null,
    owner: asset.owner,
  };
}

/** Loads posts by profile and index. The result does not contain burned or missing posts. */
export async function loadPosts(rpc: ForeverinkRpc, refs: PostRef[]): Promise<Post[]> {
  const [collection, addresses] = await Promise.all([
    collectionAddress(),
    Promise.all(refs.map((ref) => postAddress(ref.profile, ref.index))),
  ]);
  const accounts = await fetchAccounts(rpc, addresses);
  const posts: Post[] = [];
  accounts.forEach((account, i) => {
    const asset = decodePost(addresses[i], account, collection);
    if (asset) posts.push(toPost(addresses[i], asset, refs[i].profile, refs[i].index));
  });
  return posts;
}

/**
 * Loads posts from their addresses, for example from links and parent posts.
 * The map has null for each address that is not a live foreverink post.
 */
export async function loadPostsByAddress(
  rpc: ForeverinkRpc,
  addresses: Address[],
): Promise<Map<Address, Post | null>> {
  const [collection, accounts] = await Promise.all([
    collectionAddress(),
    fetchAccounts(rpc, addresses),
  ]);
  const posts = await Promise.all(
    accounts.map(async (account, i) => {
      const address = addresses[i];
      const asset = decodePost(address, account, collection);
      if (!asset) return null;
      const { author, index } = asset.attributes;
      if (!author || !isAddress(author) || !index || !/^\d+$/.test(index)) return null;
      // Do not trust the attributes alone. The address must be the post PDA of the author.
      if ((await postAddress(author, BigInt(index))) !== address) return null;
      return toPost(address, asset, author, BigInt(index));
    }),
  );
  return new Map(addresses.map((address, i) => [address, posts[i]]));
}

/**
 * Loads one post from its address, for example from a shared link.
 * Returns null if the account is not a live foreverink post.
 */
export async function loadPost(rpc: ForeverinkRpc, address: Address): Promise<Post | null> {
  return (await loadPostsByAddress(rpc, [address])).get(address) ?? null;
}

function newestFirst(a: Post, b: Post): number {
  return b.createdAt - a.createdAt || Number(b.index - a.index);
}

/** Joins lists of posts, newest first. A post that is in two lists shows one time. */
export function mergePosts(...lists: Post[][]): Post[] {
  const byAddress = new Map<Address, Post>();
  for (const list of lists) for (const post of list) byAddress.set(post.address, post);
  return [...byAddress.values()].sort(newestFirst);
}

function latestRefs(profile: ProfileEntry, count: number): PostRef[] {
  const refs: PostRef[] = [];
  const total = profile.data.postCount;
  for (let index = total - 1n; index >= 0n && refs.length < count; index--) {
    refs.push({ profile: profile.address, index });
  }
  return refs;
}

/**
 * The next index to read for each profile. The feed did not load the posts below this index yet.
 * A profile without an entry starts at its newest post.
 */
export type FeedCursor = ReadonlyMap<Address, bigint>;

export type FeedOptions = {
  /** The maximum number of getMultipleAccounts requests (100 posts each) for one page. */
  maxRequests?: number;
  /** The maximum number of posts of one profile in one page. */
  perProfile?: number;
};

export type FeedPlan = { refs: PostRef[]; cursor: FeedCursor; more: boolean };

/**
 * Chooses the posts of the next feed page. A page reads at most `maxRequests × 100` posts for
 * any number of profiles. Each profile gives its newest posts that the feed did not load yet.
 * If the budget cannot give one post to each profile, the profiles with the most posts to read
 * go first. `more` is true while some posts are not loaded.
 */
export function planFeed(
  profiles: ProfileEntry[],
  cursor: FeedCursor = new Map(),
  options: FeedOptions = {},
): FeedPlan {
  const { maxRequests = 10, perProfile = 20 } = options;
  const budget = maxRequests * MAX_ACCOUNTS_PER_REQUEST;
  const nextOf = (profile: ProfileEntry) => cursor.get(profile.address) ?? profile.data.postCount;
  const open = profiles
    .map((profile) => ({ address: profile.address, next: nextOf(profile) }))
    .filter((entry) => entry.next > 0n)
    // The most posts to read first. The address keeps the order stable.
    .sort((a, b) =>
      a.next !== b.next ? (a.next > b.next ? -1 : 1) : a.address < b.address ? -1 : 1,
    );
  const share = Math.max(1, Math.min(perProfile, Math.floor(budget / Math.max(1, open.length))));

  const refs: PostRef[] = [];
  const next = new Map(cursor);
  for (const entry of open) {
    const room = budget - refs.length;
    if (room <= 0) break;
    let take = BigInt(Math.min(share, room));
    if (take > entry.next) take = entry.next;
    for (let index = entry.next - 1n; index >= entry.next - take; index--) {
      refs.push({ profile: entry.address, index });
    }
    next.set(entry.address, entry.next - take);
  }
  const more = profiles.some((profile) => (next.get(profile.address) ?? profile.data.postCount) > 0n);
  return { refs, cursor: next, more };
}

export type FeedPage = { posts: Post[]; cursor: FeedCursor; more: boolean };

/** Loads the next page of the feed, newest first. Without a cursor, it loads the first page. */
export async function loadFeedPage(
  rpc: ForeverinkRpc,
  profiles: ProfileEntry[],
  cursor?: FeedCursor,
  options?: FeedOptions,
): Promise<FeedPage> {
  const plan = planFeed(profiles, cursor, options);
  const posts = await loadPosts(rpc, plan.refs);
  return { posts: posts.sort(newestFirst), cursor: plan.cursor, more: plan.more };
}

/** Loads the newest posts of all profiles: the first page of the feed. */
export async function loadFeed(
  rpc: ForeverinkRpc,
  profiles: ProfileEntry[],
  options?: FeedOptions,
): Promise<Post[]> {
  return (await loadFeedPage(rpc, profiles, undefined, options)).posts;
}

/** Loads the newest posts of one author. */
export async function loadAuthorPosts(
  rpc: ForeverinkRpc,
  profile: ProfileEntry,
  limit = 100,
): Promise<Post[]> {
  return (await loadPosts(rpc, latestRefs(profile, limit))).sort(newestFirst);
}
