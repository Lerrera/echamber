// Admin commands for a deployed foreverink program. The wallet must be the admin in the config.
// Set the RPC and the wallet as for init.ts:
//   ANCHOR_PROVIDER_URL=https://api.devnet.solana.com ANCHOR_WALLET=~/.config/solana/id.json \
//     npm run admin -- <command>
//
// Commands:
//   show                          Shows the config and the collection.
//   uri-prefix <prefix>           Sets the start of the image URI of new posts, for example
//                                 https://ardrive.net/ . An empty prefix ("") turns images off.
//   collection [--name <name>] [--uri <uri>]
//                                 Changes the name or the metadata URI of the post collection.
import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { fetchCollection, mplCore } from "@metaplex-foundation/mpl-core";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { publicKey } from "@metaplex-foundation/umi";
import type { Foreverink } from "../idl/foreverink";

const idl = JSON.parse(readFileSync("idl/foreverink.json", "utf8")) as Foreverink;

function option(args: string[], name: string): string | null {
  const index = args.indexOf(name);
  if (index === -1) return null;
  const value = args[index + 1];
  if (value === undefined) throw new Error(`${name} needs a value`);
  return value;
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = new Program<Foreverink>(idl, provider);
  const configPda = PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId)[0];
  const admin = provider.wallet.publicKey;

  const show = async () => {
    const config = await program.account.config.fetch(configPda);
    const umi = createUmi(provider.connection.rpcEndpoint).use(mplCore());
    const collection = await fetchCollection(umi, publicKey(config.collection.toBase58()));
    console.log({
      admin: config.admin.toBase58(),
      royaltyBps: config.royaltyBps,
      maxPostLen: config.maxPostLen,
      uriPrefix: config.uriPrefix,
      collection: config.collection.toBase58(),
      collectionName: collection.name,
      collectionUri: collection.uri,
    });
  };

  switch (command) {
    case "show":
      break;
    case "uri-prefix": {
      const prefix = args[0];
      if (prefix === undefined) throw new Error("Give the prefix, or \"\" to turn images off.");
      const sig = await program.methods
        .updateConfig({ royaltyBps: null, maxPostLen: null, uriPrefix: prefix })
        .accountsPartial({ admin })
        .rpc();
      console.log("uri prefix set:", sig);
      break;
    }
    case "collection": {
      const name = option(args, "--name");
      const uri = option(args, "--uri");
      if (name === null && uri === null) throw new Error("Give --name, --uri, or both.");
      const config = await program.account.config.fetch(configPda);
      const sig = await program.methods
        .updateCollection(name, uri)
        .accountsPartial({ admin, collection: config.collection })
        .rpc();
      console.log("collection updated:", sig);
      break;
    }
    default:
      throw new Error("Commands: show, uri-prefix <prefix>, collection [--name <name>] [--uri <uri>]");
  }
  await show();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
