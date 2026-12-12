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
import { configAddress, postAddress } from "./addresses";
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

/** Loads posts by profile and index. The result does not contain burned or missing posts. */
export async function loadPosts(rpc: ForeverinkRpc, refs: PostRef[]): Promise<Post[]> {
  const collection = (await fetchForeverinkConfig(rpc)).collection;
  const addresses = await Promise.all(refs.map((ref) => postAddress(ref.profile, ref.index)));
  const posts: Post[] = [];
  for (let start = 0; start < addresses.length; start += MAX_ACCOUNTS_PER_REQUEST) {
    const chunk = addresses.slice(start, start + MAX_ACCOUNTS_PER_REQUEST);
    const { value } = await rpc.getMultipleAccounts(chunk, { encoding: "base64" }).send();
    value.forEach((account, offset) => {
      if (!account) return;
      const ref = refs[start + offset];
      const asset = decodeCoreAsset({
        address: chunk[offset],
        data: base64.encode(account.data[0]) as Uint8Array,
        owner: account.owner,
        lamports: account.lamports,
      });
      // Do not trust on-chain data. Accept only assets in the foreverink collection.
      if (!asset || asset.collection !== collection) return;
      posts.push({
        address: chunk[offset],
        authorProfile: ref.profile,
        index: ref.index,
        text: asset.attributes.text ?? "",
        createdAt: Number(asset.attributes.created_at ?? 0),
        parent: (asset.attributes.parent as Address | undefined) ?? null,
        owner: asset.owner,
      });
    });
  }
  return posts;
}

/**
 * Loads one post from its address, for example from a shared link.
 * Returns null if the account is not a live foreverink post.
 */
export async function loadPost(rpc: ForeverinkRpc, address: Address): Promise<Post | null> {
  const [{ value: account }, collection] = await Promise.all([
    rpc.getAccountInfo(address, { encoding: "base64" }).send(),
    fetchForeverinkConfig(rpc).then((config) => config.collection),
  ]);
  if (!account) return null;
  const asset = decodeCoreAsset({
    address,
    data: base64.encode(account.data[0]) as Uint8Array,
    owner: account.owner,
    lamports: account.lamports,
  });
  if (!asset || asset.collection !== collection) return null;
  const { author, index } = asset.attributes;
  if (!author || !isAddress(author) || !index || !/^\d+$/.test(index)) return null;
  // Do not trust the attributes alone. The address must be the post PDA of the author.
  const expected = await postAddress(author, BigInt(index));
  if (expected !== address) return null;
  return {
    address,
    authorProfile: author,
    index: BigInt(index),
    text: asset.attributes.text ?? "",
    createdAt: Number(asset.attributes.created_at ?? 0),
    parent: (asset.attributes.parent as Address | undefined) ?? null,
    owner: asset.owner,
  };
}

function newestFirst(a: Post, b: Post): number {
  return b.createdAt - a.createdAt || Number(b.index - a.index);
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
 * Loads the newest posts of all profiles.
 * The app reads the last `perProfile` posts of each profile, then sorts them by time.
 */
export async function loadFeed(
  rpc: ForeverinkRpc,
  profiles: ProfileEntry[],
  options: { perProfile?: number; limit?: number } = {},
): Promise<Post[]> {
  const { perProfile = 20, limit = 100 } = options;
  const refs = profiles.flatMap((profile) => latestRefs(profile, perProfile));
  const posts = await loadPosts(rpc, refs);
  return posts.sort(newestFirst).slice(0, limit);
}

/** Loads the newest posts of one author. */
export async function loadAuthorPosts(
  rpc: ForeverinkRpc,
  profile: ProfileEntry,
  limit = 100,
): Promise<Post[]> {
  return (await loadPosts(rpc, latestRefs(profile, limit))).sort(newestFirst);
}
