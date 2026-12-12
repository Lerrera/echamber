// Run this script one time after the deploy.
// It creates the config and the Core collection.
// To run it, set the RPC and the wallet of the upgrade authority:
//   ANCHOR_PROVIDER_URL=https://api.devnet.solana.com ANCHOR_WALLET=~/.config/solana/id.json npm run init
// It is safe to run the script again. It skips the config if it already exists.
import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import type { Foreverink } from "../idl/foreverink";

// Run from the root of the repository, as `anchor test` and `anchor run` do.
const idl = JSON.parse(readFileSync("idl/foreverink.json", "utf8")) as Foreverink;

const BPF_UPGRADEABLE_LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");

// The v1 default values. Change them before the mainnet deploy, if necessary.
const SETTINGS = {
  royaltyBps: 500, // 5% resale royalty to the author
  maxPostLen: 500,
  uriPrefix: "",
  collectionName: "foreverink posts",
  collectionUri: "",
};

async function main() {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = new Program<Foreverink>(idl, provider);
  const admin = provider.wallet.publicKey;
  const pda = (seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, program.programId)[0];

  const configPda = pda([Buffer.from("config")]);
  if (await provider.connection.getAccountInfo(configPda)) {
    console.log("config exists:", configPda.toBase58());
  } else {
    const programData = PublicKey.findProgramAddressSync(
      [program.programId.toBuffer()],
      BPF_UPGRADEABLE_LOADER
    )[0];
    const sig = await program.methods
      .initialize(SETTINGS)
      .accountsPartial({ admin, programData })
      .rpc();
    console.log("initialized:", sig);
  }

  const config = await program.account.config.fetch(configPda);
  console.log("collection:", config.collection.toBase58());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
