// Smoke test for the app library on a local validator.
// It uses the same functions as the UI, but it signs with keypairs instead of a wallet.
//
// Start a validator with the foreverink program and Metaplex Core. Then run:
//   ADMIN_KEYPAIR=<upgrade authority keypair> npm run smoke
import assert from "node:assert/strict";
import {
  AccountRole,
  createClient,
  getU32Encoder,
  getU64Encoder,
  lamports,
  type Address,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import { solanaLocalRpc } from "@solana/kit-plugin-rpc";
import { airdropSigner, generatedSigner, signerFromFile } from "@solana/kit-plugin-signer";
import { getInitializeInstructionAsync } from "../src/generated";
import {
  acceptProfileAuthority,
  burnPost,
  createPost,
  createProfile,
  describeError,
  findPendingProfiles,
  findProfileByAuthority,
  loadAuthorPosts,
  loadFeed,
  loadPosts,
  loadProfiles,
  proposeProfileAuthority,
  transferPost,
  withdrawEarnings,
  configAddress,
  programDataAddress,
  SYSTEM_PROGRAM_ADDRESS,
} from "../src/lib";

const rpcUrl = process.env.SMOKE_RPC_URL ?? "http://127.0.0.1:8899";
const adminKeypair = process.env.ADMIN_KEYPAIR;
if (!adminKeypair)
  throw new Error("Set ADMIN_KEYPAIR to the keypair file of the upgrade authority.");
const transactionConfig = { version: 1 } as const;

async function userClient() {
  return createClient()
    .use(generatedSigner())
    .use(solanaLocalRpc({ rpcUrl, transactionConfig }))
    .use(airdropSigner(lamports(10_000_000_000n)));
}

function step(message: string) {
  console.log(`- ${message}`);
}

const SYSTEM_TRANSFER = 2;

/** Builds a System Program transfer. */
function transferSol(from: TransactionSigner, to: Address, amount: bigint): Instruction {
  const data = new Uint8Array(12);
  data.set(getU32Encoder().encode(SYSTEM_TRANSFER), 0);
  data.set(getU64Encoder().encode(amount), 4);
  return {
    programAddress: SYSTEM_PROGRAM_ADDRESS,
    accounts: [
      { address: from.address, role: AccountRole.WRITABLE_SIGNER, signer: from },
      { address: to, role: AccountRole.WRITABLE },
    ],
    data,
  } as Instruction;
}

async function main() {
  const admin = await createClient()
    .use(signerFromFile(adminKeypair!))
    .use(solanaLocalRpc({ rpcUrl, transactionConfig }));

  const existing = await admin.rpc
    .getAccountInfo(await configAddress(), { encoding: "base64" })
    .send();
  if (!existing.value) {
    step("Initialize the config and the collection.");
    await admin.sendTransaction([
      await getInitializeInstructionAsync({
        admin: admin.identity,
        programData: await programDataAddress(),
        royaltyBps: 500,
        maxPostLen: 500,
        uriPrefix: "",
        collectionName: "foreverink posts",
        collectionUri: "",
      }),
    ]);
  }

  const [alice, bob, dave] = await Promise.all([userClient(), userClient(), userClient()]);

  step("Create two profiles.");
  await createProfile(alice, "alice", "posting on-chain");
  await createProfile(bob, "bob", "");
  const aliceProfile = await findProfileByAuthority(alice.rpc, alice.identity.address);
  const bobProfile = await findProfileByAuthority(bob.rpc, bob.identity.address);
  assert.ok(aliceProfile && bobProfile, "the app finds both profiles by authority");
  assert.equal(aliceProfile.data.displayName, "alice");

  step("Create a post and a reply.");
  const text = "gm from the smoke test 🌞";
  const post = await createPost(alice, { profile: aliceProfile.address, text });
  const reply = await createPost(bob, {
    profile: bobProfile.address,
    text: "reply from bob",
    parent: post,
  });

  step("A reply to a reply fails.");
  const nested = await createPost(alice, {
    profile: aliceProfile.address,
    text: "reply to a reply",
    parent: reply,
  }).then(
    () => null,
    (error: unknown) => describeError(error),
  );
  assert.equal(nested, "Parent is a reply: replies cannot have replies");

  step("Load the global feed from the RPC.");
  let feed = await loadFeed(alice.rpc, await loadProfiles(alice.rpc));
  const loaded = feed.find((p) => p.address === post);
  const loadedReply = feed.find((p) => p.address === reply);
  assert.ok(loaded && loadedReply, "the feed contains the post and the reply");
  assert.equal(loaded.text, text);
  assert.equal(loaded.owner, alice.identity.address);
  assert.equal(loadedReply.parent, post);

  step("Transfer the post to bob.");
  await transferPost(alice, post, bob.identity.address);
  const [current] = await loadPosts(bob.rpc, [{ profile: aliceProfile.address, index: 0n }]);
  assert.equal(current.owner, bob.identity.address);

  step("Withdraw the author earnings.");
  // A marketplace pays the resale royalty to the profile. Send SOL to the profile to do the same.
  await bob.sendTransaction([transferSol(bob.identity, aliceProfile.address, 5_000_000n)]);
  const aliceBefore = (await alice.rpc.getBalance(alice.identity.address).send()).value;
  await withdrawEarnings(alice, aliceProfile.address);
  const aliceAfter = (await alice.rpc.getBalance(alice.identity.address).send()).value;
  assert.ok(aliceAfter > aliceBefore, "the author receives the earnings");

  step("Move alice's profile to dave's wallet.");
  await proposeProfileAuthority(alice, aliceProfile.address, dave.identity.address);
  const pending = await findPendingProfiles(dave.rpc, dave.identity.address);
  assert.deepEqual(
    pending.map((p) => p.address),
    [aliceProfile.address],
  );
  await acceptProfileAuthority(dave, aliceProfile.address);
  const moved = await findProfileByAuthority(dave.rpc, dave.identity.address);
  assert.equal(moved?.address, aliceProfile.address);
  const davePost = await createPost(dave, { profile: aliceProfile.address, text: "new wallet" });
  // Read the profile again. Its post count changed with the new post.
  const refreshed = await findProfileByAuthority(dave.rpc, dave.identity.address);
  const timeline = await loadAuthorPosts(dave.rpc, refreshed!);
  assert.deepEqual(
    timeline.map((p) => p.address),
    [davePost, post],
  );

  step("Show a clear message for a program error.");
  let message = "";
  try {
    await createPost(dave, { profile: aliceProfile.address, text: "a".repeat(501) });
  } catch (error) {
    message = describeError(error);
  }
  assert.equal(message, "Post text is too long");

  step("Burn the post. The feed then does not show it.");
  await burnPost(bob, post);
  feed = await loadFeed(bob.rpc, await loadProfiles(bob.rpc));
  assert.ok(!feed.some((p) => p.address === post), "the feed does not contain the burned post");
  assert.ok(feed.some((p) => p.address === reply));

  console.log("smoke test passed");
}

main().catch((error) => {
  console.error(describeError(error));
  console.error(error);
  process.exit(1);
});
