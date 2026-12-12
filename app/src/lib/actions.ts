// Builds and sends the foreverink transactions. The functions accept any Kit client that has
// an RPC, an identity, and transaction sending. The app uses a wallet client.
// The smoke test uses a keypair client.
import type { Address, Instruction, TransactionSigner } from "@solana/kit";
import {
  FOREVERINK_PROGRAM_ADDRESS,
  fetchProfile,
  getAcceptProfileAuthorityInstruction,
  getCreatePostInstructionAsync,
  getCreateProfileInstructionAsync,
  getProposeProfileAuthorityInstruction,
  getUpdateProfileInstruction,
  getWithdrawEarningsInstruction,
} from "../generated";
import { postAddress } from "./addresses";
import { getCoreBurnInstruction, getCoreTransferInstruction } from "./core";
import { fetchForeverinkConfig, type ForeverinkRpc } from "./feed";

export type ForeverinkClient = {
  rpc: ForeverinkRpc;
  identity: TransactionSigner;
  sendTransaction(
    instructions: readonly Instruction[],
    config?: { abortSignal?: AbortSignal },
  ): Promise<unknown>;
};

export async function createProfile(client: ForeverinkClient, displayName: string, bio: string) {
  const instruction = await getCreateProfileInstructionAsync({
    wallet: client.identity,
    displayName,
    bio,
  });
  await client.sendTransaction([instruction]);
}

/** Changes the display name and the bio of a profile. `null` keeps the current value. */
export async function updateProfile(
  client: ForeverinkClient,
  profile: Address,
  changes: { displayName: string | null; bio: string | null },
) {
  const instruction = getUpdateProfileInstruction({
    authority: client.identity,
    profile,
    displayName: changes.displayName,
    bio: changes.bio,
  });
  await client.sendTransaction([instruction]);
}

/**
 * Makes the image of a post before the mint and returns the Arweave id of its metadata JSON.
 * `prefix` is the gateway in the config. Return `null` to post without an image.
 */
export type PrepareImage = (post: Address, prefix: string) => Promise<Uint8Array | null>;

/**
 * Creates a post and returns its address. Give `parent` to create a reply.
 * Give `prepareImage` to add an image. The config must have a URI prefix, or the post has none.
 */
export async function createPost(
  client: ForeverinkClient,
  input: { profile: Address; text: string; parent?: Address | null; prepareImage?: PrepareImage },
): Promise<Address> {
  const [config, profile] = await Promise.all([
    fetchForeverinkConfig(client.rpc),
    fetchProfile(client.rpc, input.profile),
  ]);
  const post = await postAddress(input.profile, profile.data.postCount);
  const image =
    input.prepareImage && config.uriPrefix
      ? await input.prepareImage(post, config.uriPrefix)
      : null;
  const instruction = await getCreatePostInstructionAsync({
    author: client.identity,
    profile: input.profile,
    post,
    collection: config.collection,
    parent: input.parent ?? undefined,
    program: FOREVERINK_PROGRAM_ADDRESS,
    text: input.text,
    image,
  });
  await client.sendTransaction([instruction]);
  return post;
}

/** Withdraws all author earnings (resale royalties) above the rent-exempt minimum. */
export async function withdrawEarnings(client: ForeverinkClient, profile: Address) {
  const instruction = getWithdrawEarningsInstruction({
    authority: client.identity,
    profile,
    amount: null,
  });
  await client.sendTransaction([instruction]);
}

/** Step 1 to move a profile to a different wallet. `null` cancels the proposal. */
export async function proposeProfileAuthority(
  client: ForeverinkClient,
  profile: Address,
  newAuthority: Address | null,
) {
  const instruction = getProposeProfileAuthorityInstruction({
    authority: client.identity,
    profile,
    newAuthority,
  });
  await client.sendTransaction([instruction]);
}

/** Step 2: the new wallet takes control of the profile. */
export async function acceptProfileAuthority(client: ForeverinkClient, profile: Address) {
  const instruction = getAcceptProfileAuthorityInstruction({
    newAuthority: client.identity,
    profile,
  });
  await client.sendTransaction([instruction]);
}

export async function transferPost(client: ForeverinkClient, post: Address, newOwner: Address) {
  const config = await fetchForeverinkConfig(client.rpc);
  const instruction = getCoreTransferInstruction({
    asset: post,
    collection: config.collection,
    owner: client.identity,
    newOwner,
  });
  await client.sendTransaction([instruction]);
}

export async function burnPost(client: ForeverinkClient, post: Address) {
  const config = await fetchForeverinkConfig(client.rpc);
  const instruction = getCoreBurnInstruction({
    asset: post,
    collection: config.collection,
    owner: client.identity,
  });
  await client.sendTransaction([instruction]);
}
