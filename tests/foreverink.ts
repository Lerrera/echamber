import * as anchor from "@coral-xyz/anchor";
import { BN, Program } from "@coral-xyz/anchor";
import {
  ComputeBudgetProgram,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import { assert } from "chai";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import {
  addPlugin,
  burn,
  fetchAsset,
  fetchCollection,
  mplCore,
  transfer,
} from "@metaplex-foundation/mpl-core";
import {
  createSignerFromKeypair,
  publicKey as umiPk,
  signerIdentity,
} from "@metaplex-foundation/umi";
import { readFileSync } from "node:fs";
import type { Foreverink } from "../idl/foreverink";

// Run from the root of the repository, as `anchor test` and `anchor run` do.
const idl = JSON.parse(readFileSync("idl/foreverink.json", "utf8")) as Foreverink;

const MPL_CORE = new PublicKey("CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d");
const BPF_UPGRADEABLE_LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
const ROYALTY_BPS = 500;
const CU_LIMIT = ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 });

describe("foreverink", () => {
  // Send and read at the same commitment level.
  // The default provider confirms at "processed", and a "confirmed" read can then show old state.
  const envProvider = anchor.AnchorProvider.env();
  const connection = new anchor.web3.Connection(envProvider.connection.rpcEndpoint, "confirmed");
  const provider = new anchor.AnchorProvider(connection, envProvider.wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  anchor.setProvider(provider);
  // The program is not an Anchor program. Thus, load the client from the IDL in the repository.
  const program = new Program<Foreverink>(idl, provider);
  const admin = provider.wallet as anchor.Wallet;

  // ---------------------------------------------------------------- addresses
  const pda = (seeds: (Buffer | Uint8Array)[]) =>
    PublicKey.findProgramAddressSync(seeds, program.programId)[0];
  const configPda = pda([Buffer.from("config")]);
  const coreAuthority = pda([Buffer.from("core_authority")]);
  const collectionPda = pda([Buffer.from("collection")]);
  const profilePda = (creator: PublicKey) => pda([Buffer.from("profile"), creator.toBuffer()]);
  const postPda = (profile: PublicKey, index: number) =>
    pda([Buffer.from("post"), profile.toBuffer(), new BN(index).toArrayLike(Buffer, "le", 8)]);
  const programData = PublicKey.findProgramAddressSync(
    [program.programId.toBuffer()],
    BPF_UPGRADEABLE_LOADER
  )[0];

  // ---------------------------------------------------------------- wallets
  const alice = Keypair.generate();
  const bob = Keypair.generate();
  const carol = Keypair.generate();
  const dave = Keypair.generate();
  const mallory = Keypair.generate();
  const aliceProfile = profilePda(alice.publicKey);
  const bobProfile = profilePda(bob.publicKey);

  // ---------------------------------------------------------------- helpers
  const umiFor = (kp: Keypair) => {
    const umi = createUmi(connection.rpcEndpoint, "confirmed").use(mplCore());
    const signer = createSignerFromKeypair(umi, umi.eddsa.createKeypairFromSecretKey(kp.secretKey));
    return umi.use(signerIdentity(signer));
  };
  const readUmi = createUmi(connection.rpcEndpoint, "confirmed").use(mplCore());

  async function fund(to: PublicKey, sol = 10) {
    const sig = await connection.requestAirdrop(to, sol * LAMPORTS_PER_SOL);
    const bh = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature: sig, ...bh }, "confirmed");
  }

  async function balance(pk: PublicKey) {
    return connection.getBalance(pk, "confirmed");
  }

  async function expectFail(p: Promise<unknown>, match: string) {
    let err: any;
    try {
      await p;
    } catch (e) {
      err = e;
    }
    assert.ok(err, `expected failure matching "${match}", but the transaction succeeded`);
    const text = [
      err?.error?.errorCode?.code,
      err?.message,
      ...(err?.logs ?? err?.transactionLogs ?? []),
    ].join("\n");
    assert.include(text, match);
  }

  async function createPost(
    signer: Keypair,
    profile: PublicKey,
    text: string,
    parent: PublicKey | null = null,
    image: number[] | null = null
  ) {
    const p = await program.account.profile.fetch(profile);
    const post = postPda(profile, p.postCount.toNumber());
    const sig = await program.methods
      .createPost(text, image)
      .accountsPartial({
        author: signer.publicKey,
        profile,
        post,
        collection: collectionPda,
        parent,
      })
      .preInstructions([CU_LIMIT])
      .signers([signer])
      .rpc();
    return { post, sig };
  }

  const attr = (asset: any, key: string) =>
    asset.attributes?.attributeList.find((a: any) => a.key === key)?.value;

  before(async () => {
    await Promise.all([alice, bob, carol, dave, mallory].map((k) => fund(k.publicKey)));
  });

  // ---------------------------------------------------------------- setup

  it("only the upgrade authority can initialize", async () => {
    const args = {
      royaltyBps: ROYALTY_BPS,
      maxPostLen: 500,
      uriPrefix: "",
      collectionName: "foreverink posts",
      collectionUri: "",
    };
    await expectFail(
      program.methods
        .initialize(args)
        .accountsPartial({ admin: mallory.publicKey, programData })
        .signers([mallory])
        .rpc(),
      "Unauthorized"
    );

    await program.methods.initialize(args).accountsPartial({ admin: admin.publicKey, programData }).rpc();

    const config = await program.account.config.fetch(configPda);
    assert.ok(config.admin.equals(admin.publicKey));
    assert.ok(config.collection.equals(collectionPda));
    const collection = await fetchCollection(readUmi, collectionPda.toBase58());
    assert.equal(collection.updateAuthority.toString(), coreAuthority.toBase58());
  });

  it("enforces config limits and admin-only config", async () => {
    await expectFail(
      program.methods
        .updateConfig({ ...emptyUpdate(), royaltyBps: 1001 })
        .accountsPartial({ admin: admin.publicKey })
        .rpc(),
      "InvalidRoyalty"
    );
    await expectFail(
      program.methods
        .updateConfig({ ...emptyUpdate(), maxPostLen: 501 })
        .accountsPartial({ admin: admin.publicKey })
        .rpc(),
      "InvalidMaxPostLen"
    );
    await expectFail(
      program.methods
        .updateConfig({ ...emptyUpdate(), maxPostLen: 100 })
        .accountsPartial({ admin: mallory.publicKey })
        .signers([mallory])
        .rpc(),
      "Unauthorized"
    );
  });

  // ---------------------------------------------------------------- profiles & posts

  it("creates profiles", async () => {
    await program.methods
      .createProfile("alice", "posting on-chain")
      .accountsPartial({ wallet: alice.publicKey })
      .signers([alice])
      .rpc();
    await program.methods
      .createProfile("bob", "")
      .accountsPartial({ wallet: bob.publicKey })
      .signers([bob])
      .rpc();
    await expectFail(
      program.methods
        .createProfile("x".repeat(33), "")
        .accountsPartial({ wallet: carol.publicKey })
        .signers([carol])
        .rpc(),
      "DisplayNameTooLong"
    );

    // Find the profile of a wallet with a memcmp filter on `authority` at offset 40.
    const found = await program.account.profile.all([
      { memcmp: { offset: 40, bytes: alice.publicKey.toBase58() } },
    ]);
    assert.equal(found.length, 1);
    assert.ok(found[0].publicKey.equals(aliceProfile));
  });

  it("creates a fully on-chain post as a Core asset", async () => {
    const text = "gm. this post lives entirely on Solana 🌞";
    const { post, sig } = await createPost(alice, aliceProfile, text);
    assert.ok(post.equals(postPda(aliceProfile, 0)));

    const asset = await fetchAsset(readUmi, post.toBase58());
    assert.equal(asset.owner.toString(), alice.publicKey.toBase58());
    assert.equal(attr(asset, "text"), text);
    assert.equal(attr(asset, "author"), aliceProfile.toBase58());
    assert.equal(attr(asset, "index"), "0");
    assert.equal(asset.royalties?.basisPoints, ROYALTY_BPS);
    assert.equal(asset.royalties?.creators[0].address.toString(), aliceProfile.toBase58());
    assert.isUndefined(asset.appDatas?.[0], "a post has no AppData plugin");

    const profile = await program.account.profile.fetch(aliceProfile);
    assert.equal(profile.postCount.toNumber(), 1);

    // Measure the rent per post and the compute units per create_post.
    const tx = await connection.getTransaction(sig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    const info = await connection.getAccountInfo(post);
    console.log(
      `      create_post: ${tx?.meta?.computeUnitsConsumed} CU, post account ${info?.data.length} bytes,` +
        ` rent ${(info!.lamports / LAMPORTS_PER_SOL).toFixed(6)} SOL (${text.length} chars)`
    );
  });

  it("fits a max-length post in one transaction", async () => {
    const { post, sig } = await createPost(alice, aliceProfile, "a".repeat(500));
    const info = await connection.getAccountInfo(post);
    const tx = await connection.getTransaction(sig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    console.log(
      `      500-byte post: ${tx?.meta?.computeUnitsConsumed} CU, rent ${(info!.lamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`
    );
  });

  // ---------------------------------------------------------------- images

  // An Arweave id: 32 bytes. Its base64url text is 43 characters.
  const ARWEAVE_ID = "VUziIKpbV3_12NlkFoRG9ObRI9Jbg5gR8hZTCbAVjVk";
  const imageBytes = () => Array.from(Buffer.from(ARWEAVE_ID, "base64url"));

  it("needs a uri prefix for a post with an image", async () => {
    await expectFail(createPost(alice, aliceProfile, "no prefix", null, imageBytes()), "NoUriPrefix");
  });

  it("writes the Arweave uri of a post with an image", async () => {
    await program.methods
      .updateConfig({ ...emptyUpdate(), uriPrefix: "https://ardrive.net/" })
      .accountsPartial({ admin: admin.publicKey })
      .rpc();
    const { post } = await createPost(alice, aliceProfile, "with a picture", null, imageBytes());
    const asset = await fetchAsset(readUmi, post.toBase58());
    assert.equal(asset.uri, `https://ardrive.net/${ARWEAVE_ID}`);
    assert.equal(attr(asset, "text"), "with a picture");

    const plain = await createPost(alice, aliceProfile, "without a picture");
    assert.equal((await fetchAsset(readUmi, plain.post.toBase58())).uri, "");
  });

  it("fits a max-length reply with an image in one transaction", async () => {
    const parent = postPda(aliceProfile, 0);
    const { post, sig } = await createPost(bob, bobProfile, "b".repeat(500), parent, imageBytes());
    const tx = await connection.getTransaction(sig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    const size = tx!.transaction.message.serialize().length + 64 * tx!.transaction.signatures.length + 1;
    const info = await connection.getAccountInfo(post);
    console.log(
      `      500-byte reply with image: ${size} of 1232 bytes, ${tx?.meta?.computeUnitsConsumed} CU,` +
        ` rent ${(info!.lamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`
    );
  });

  it("lets only the admin change the collection", async () => {
    const accounts = { admin: admin.publicKey, collection: collectionPda };
    await expectFail(
      program.methods
        .updateCollection("stolen", null)
        .accountsPartial({ ...accounts, admin: mallory.publicKey })
        .signers([mallory])
        .rpc(),
      "Unauthorized"
    );
    await expectFail(
      program.methods.updateCollection("", null).accountsPartial(accounts).rpc(),
      "InvalidCollectionMetadata"
    );
    const uri = `https://ardrive.net/${ARWEAVE_ID}`;
    await program.methods.updateCollection("foreverink posts, renamed", uri).accountsPartial(accounts).rpc();
    let collection = await fetchCollection(readUmi, collectionPda.toBase58());
    assert.equal(collection.name, "foreverink posts, renamed");
    assert.equal(collection.uri, uri);

    await program.methods.updateCollection(null, "").accountsPartial(accounts).rpc();
    collection = await fetchCollection(readUmi, collectionPda.toBase58());
    assert.equal(collection.name, "foreverink posts, renamed", "None keeps the name");
    assert.equal(collection.uri, "");
  });

  it("rejects bad posts", async () => {
    await expectFail(createPost(alice, aliceProfile, "a".repeat(501)), "PostTooLong");
    await expectFail(createPost(alice, aliceProfile, "   "), "EmptyPost");
    await expectFail(createPost(bob, aliceProfile, "not my profile"), "Unauthorized");
  });

  it("creates replies and rejects invalid parents", async () => {
    const parent = postPda(aliceProfile, 0);
    const { post } = await createPost(bob, bobProfile, "replying on-chain", parent);
    const asset = await fetchAsset(readUmi, post.toBase58());
    assert.equal(attr(asset, "parent"), parent.toBase58());

    await expectFail(createPost(bob, bobProfile, "bad parent", bob.publicKey), "InvalidParent");
    await expectFail(createPost(alice, aliceProfile, "reply to a reply", post), "ReplyToReply");
  });

  it("reads the parent correctly when its holder added a plugin", async () => {
    // An owner can add plugins to a post. Core then stores more records in the plugin registry.
    // The "Address" authority adds 32 bytes to a record, so it moves the records after it.
    const addDelegate = async (holder: Keypair, post: PublicKey) => {
      const umi = umiFor(holder);
      await addPlugin(umi, {
        asset: umiPk(post.toBase58()),
        collection: umiPk(collectionPda.toBase58()),
        plugin: { type: "TransferDelegate", authority: { type: "Address", address: umiPk(carol.publicKey.toBase58()) } },
      }).sendAndConfirm(umi);
    };
    const { post } = await createPost(alice, aliceProfile, "a post with a delegate");
    await addDelegate(alice, post);
    const { post: reply } = await createPost(bob, bobProfile, "a reply to it", post);
    await addDelegate(bob, reply);
    const asset = await fetchAsset(readUmi, reply.toBase58());
    assert.ok(asset.transferDelegate, "the reply has the delegate");
    await expectFail(createPost(alice, aliceProfile, "a reply to the reply", reply), "ReplyToReply");
  });

  // ---------------------------------------------------------------- transfers

  it("transfers a post and keeps its author", async () => {
    const post = postPda(aliceProfile, 0);
    const umi = umiFor(alice);
    const asset = await fetchAsset(umi, post.toBase58());
    const collection = await fetchCollection(umi, collectionPda.toBase58());
    await transfer(umi, { asset, collection, newOwner: umiPk(carol.publicKey.toBase58()) }).sendAndConfirm(umi);

    const moved = await fetchAsset(readUmi, post.toBase58());
    assert.equal(moved.owner.toString(), carol.publicKey.toBase58());
    assert.equal(attr(moved, "author"), aliceProfile.toBase58());
  });

  // ---------------------------------------------------------------- wallet migration

  it("moves a profile to a new wallet", async () => {
    await program.methods
      .proposeProfileAuthority(dave.publicKey)
      .accountsPartial({ authority: alice.publicKey, profile: aliceProfile })
      .signers([alice])
      .rpc();
    await expectFail(
      program.methods
        .acceptProfileAuthority()
        .accountsPartial({ newAuthority: mallory.publicKey, profile: aliceProfile })
        .signers([mallory])
        .rpc(),
      "NoPendingAuthority"
    );
    await program.methods
      .acceptProfileAuthority()
      .accountsPartial({ newAuthority: dave.publicKey, profile: aliceProfile })
      .signers([dave])
      .rpc();

    await expectFail(createPost(alice, aliceProfile, "old wallet"), "Unauthorized");
    const { post } = await createPost(dave, aliceProfile, "same profile, new wallet");
    const asset = await fetchAsset(readUmi, post.toBase58());
    assert.equal(attr(asset, "author"), aliceProfile.toBase58());

    // A marketplace pays the resale royalty to the profile. Send SOL to the profile to do the same.
    await provider.sendAndConfirm(
      new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: admin.publicKey,
          toPubkey: aliceProfile,
          lamports: 5_000_000,
        })
      )
    );

    await expectFail(
      program.methods
        .withdrawEarnings(null)
        .accountsPartial({ authority: alice.publicKey, profile: aliceProfile })
        .signers([alice])
        .rpc(),
      "Unauthorized"
    );
    const daveBefore = await balance(dave.publicKey);
    await program.methods
      .withdrawEarnings(null)
      .accountsPartial({ authority: dave.publicKey, profile: aliceProfile })
      .signers([dave])
      .rpc();
    assert.isAbove(await balance(dave.publicKey), daveBefore);
    const info = await connection.getAccountInfo(aliceProfile);
    assert.equal(info!.lamports, await connection.getMinimumBalanceForRentExemption(info!.data.length));
    await expectFail(
      program.methods
        .withdrawEarnings(null)
        .accountsPartial({ authority: dave.publicKey, profile: aliceProfile })
        .signers([dave])
        .rpc(),
      "NothingToWithdraw"
    );
  });

  // ---------------------------------------------------------------- burn

  it("a burned post cannot be a parent", async () => {
    const post = postPda(aliceProfile, 0);
    const umi = umiFor(carol);
    const asset = await fetchAsset(umi, post.toBase58());
    const collection = await fetchCollection(umi, collectionPda.toBase58());
    await burn(umi, { asset, collection }).sendAndConfirm(umi);
    await expectFail(createPost(bob, bobProfile, "reply to a burned post", post), "InvalidParent");
  });
});

function emptyUpdate() {
  return {
    royaltyBps: null,
    maxPostLen: null,
    uriPrefix: null,
  };
}
