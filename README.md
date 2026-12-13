# foreverink

foreverink is a permanent public ledger on Solana. It is not a social network. All post data is on-chain.

A social network needs fast and free posts. foreverink does not. Each post costs SOL: rent and the Metaplex Core fee (see [Costs](#costs)). This cost is the price of a permanent record.

Each post is a [Metaplex Core](https://developers.metaplex.com/core) NFT. The NFT keeps the post text on-chain. The protocol does not use a backend server. Only the image that wallets show is off-chain, on Arweave (see [Images](#images)).

Users can transfer and sell posts like other NFTs. A resale royalty goes to the author profile.

v1 contains posts, replies, and profiles. It does not contain likes. Paid likes are planned for a later version.

## Open source

The program, this repository, and the app are open source. The program on Solana is the source of truth. The app is not. The app only reads the program and sends transactions to it.

The deployed program is a verifiable build. Anyone can check that it comes from this repository. See [Verify the program](#verify-the-program).

Anyone can make a different website, app, bot, or indexer for the same posts with any Solana RPC. A new interface does not change the program or the posts.

## Design

| Data | Location |
|---|---|
| Post text, author, parent post, and time of creation | The Core **Attributes** plugin of the post. The plugin authority is `None`. Thus, nobody can change this data. |
| Resale royalty | The Core **Royalties** plugin of the post. It pays the author profile. |
| Post address | `PDA(["post", profile, index])`. A client can load the timeline of an author with `getMultipleAccounts`. The client does not need an indexer. |
| Global feed | One Core collection contains all posts: `PDA(["collection"])`. The app builds the feed from a plain RPC (see [Frontend](#frontend)). A DAS provider can also give the feed with `getAssetsByGroup(collection, sortBy: created)`. |
| Wallet image | The Core `uri` of the post: `Config.uri_prefix` + the Arweave id of a metadata JSON. The JSON names a PNG of the text on Arweave. See [Images](#images). |
| Profile | `PDA(["profile", creator_wallet])`. The profile keeps the identity and the earnings of the author. The authority can move the profile to a new wallet in two steps: propose and accept. |

### Planned: paid likes

A later version adds paid likes with a program upgrade. `Config.reserved` has space for the like settings. Thus, the config does not need a migration.

### Instructions

| Instruction | Signer |
|---|---|
| `initialize` | The upgrade authority of the program. Run it one time. It creates the config and the collection. |
| `update_config`, `transfer_admin`, `update_collection(name?, uri?)` | The admin. `update_collection` changes the name or the metadata URI of the post collection. |
| `create_profile` | Any wallet |
| `update_profile`, `propose_profile_authority`, `withdraw_earnings` | The profile authority |
| `accept_profile_authority` | The proposed new authority |
| `create_post(text, image?)` | The profile authority. The maximum text length is 500 bytes. The optional `parent` account makes the post a reply. The parent must be a post that is not a reply (error `ReplyToReply`). The optional `image` is the 32-byte Arweave id of the metadata JSON. A client that sends only `text` creates a post without an image. |

### Images

Wallets show an image for each NFT. The app makes it before the mint:

1. The app draws the text as a 1000×1000 grayscale PNG (`app/src/image/render.ts`, with the layout in `app/src/image/layout.ts`). The image of a reply also shows the text of the parent post: smaller, grey, and above the reply. The app uses resvg (WebAssembly), a static instance of Archivo (`app/src/image/archivo-image.ttf`), and fflate for the PNG compression. Thus, the same texts give the same PNG bytes on every device.
2. The app uploads the PNG and a metadata JSON to Arweave through [ArDrive Turbo](https://ardrive.io/turbo). Turbo stores files under about 100 KiB at no cost. A new ed25519 key for each session signs the ANS-104 data items (`app/src/image/arweave.ts`). The user's wallet does not sign the upload.
3. The app waits until the gateway serves both files. Wallets read the metadata soon after the mint, and some wallets keep a missing image in their cache for a long time.
4. `create_post` writes `uri_prefix + base64url(id)` into the post. On devnet, `uri_prefix` is `https://ardrive.net/`. This gateway serves new uploads at once. `arweave.net` serves them only after several minutes.

Each upload has the tags `App-Name: foreverink`, `App-Version`, `Renderer`, `Client` (the host of the site), and `Post`. The upload of a reply also has the tag `Parent`, and its metadata JSON has `properties.parent`. These tags are labels. Nothing proves which app made an upload.

The program cannot read Arweave. Thus, it cannot check that the image shows the text. The text on Solana is always the original. Because the renderer is deterministic, anyone can draw the image again from the on-chain texts and compare. Renderer `foreverink-image@2` added the parent text to replies. Posts without a parent look the same as with `foreverink-image@1`. The font has no emoji and no characters outside Latin and Latin Extended. The image shows such characters as a box.

To change the font: run `python3 scripts/build-image-font.py` in `app/` (needs fontTools and brotli). A new font or a new layout changes the images. Then also change `RENDERER_VERSION` in `app/src/image/render.ts`.

For transfers, sales, and burns, use the Metaplex Core instructions. Marketplaces support these operations with no changes.

## Development

The program uses [Pinocchio](https://github.com/anza-xyz/pinocchio), not Anchor. It keeps the Anchor wire format: 8-byte discriminators, Borsh data, Anchor error logs, and Anchor event CPIs. Thus, Anchor and Codama clients work with the IDL in `idl/foreverink.json`.

### Tools

- Rust (rustup)
- Solana CLI (Agave) 4.x, with `cargo-build-sbf`
- Node 18 or later
- For the verifiable build: Docker and `solana-verify` 0.6.1 (`cargo install solana-verify --locked --version 0.6.1`)

To install the tools, use the installer in the Solana documentation: https://solana.com/docs/intro/installation. The project does not need the Anchor CLI.

### Build and test

Run these commands from the root of the repository:

```bash
npm install
npm run fixtures          # Copies the Metaplex Core program from mainnet into tests/fixtures/.
npm run build             # Builds target/deploy/foreverink.so.
cargo test -p foreverink    # Runs the Rust unit tests.
npm test                  # Builds the program, starts a local validator, and runs the end-to-end tests.
```

The Rust unit tests check the account layouts, the Core instruction data, the PDA constants, the text encoders, and the error logs.

`npm test` also shows the compute units and the rent per post. `solana-test-validator` uses an older and higher rent rate than mainnet. Thus, the local rent values are too high. It uses the wallet in `~/.config/solana/id.json` as the upgrade authority and the payer. If this file does not exist, create a wallet with `solana-keygen new`. You can also set `ANCHOR_WALLET=<keypair file>`.

### Deploy to devnet

```bash
npm run build:verifiable
solana program deploy target/deploy/foreverink.so --program-id target/deploy/foreverink-keypair.json -u devnet
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com ANCHOR_WALLET=~/.config/solana/id.json npm run init
npm run idl:publish -- devnet
```

Deploy only the verifiable build. `npm run build` uses your local Solana tools, and other tools can make different bytes. Then nobody can verify the program. See [Verify the program](#verify-the-program).

`npm run init` creates the config and the collection. The wallet must be the upgrade authority of the program.

`npm run idl:publish` writes the IDL on-chain. See [IDL](#idl).

`npm run admin` changes a deployed program. The wallet must be the admin. Set `ANCHOR_PROVIDER_URL` and `ANCHOR_WALLET` as for `npm run init`:

```bash
npm run admin -- show
npm run admin -- uri-prefix https://ardrive.net/        # "" turns post images off
npm run admin -- collection --name "foreverink posts" --uri https://ardrive.net/<json id>
```

The collection JSON and its image are files on Arweave. Upload them one time, then set the URI with `collection --uri`.

The keypair in `target/deploy/foreverink-keypair.json` sets the program address. Make a backup copy of this file. Git does not track it. If you lose the file before the first deploy, you lose the program address.

### Verify the program

A verifiable build lets anyone check that the program on-chain comes from this repository. `solana-verify` builds the program in a Docker image with fixed versions of Rust and the Solana tools. Thus, the same commit gives the same bytes on each computer. `[workspace.metadata.cli]` in `Cargo.toml` selects the image. The version must be one that the released `solana-verify` knows. Your local Solana CLI can have a different version, because it only deploys the program.

The build uses `--arch v3`. Devnet and mainnet do not accept new deploys of SBPF v0, v1, or v2 programs (SIMD-0500). Without `--arch v3`, `solana-verify` makes an SBPF v0 program, and the deploy fails.

To check the program yourself, compare the hash of the program on-chain with the hash of your own build:

```bash
solana-verify get-program-hash -u devnet A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU
npm run build:verifiable    # The last line shows the hash of target/deploy/foreverink.so.
```

If the two hashes are the same, the program on-chain comes from the commit that you built.

Docker writes the build output as root. Before the next `npm run build` or `npm test`, give the files back to your user: `sudo chown -R "$USER" target`.

`verify-from-repo` does the same check with a new clone of the public repository:

```bash
solana-verify verify-from-repo -u devnet \
  --program-id A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU \
  --library-name foreverink --arch v3 --commit-hash <commit> \
  --base-image solanafoundation/solana-verifiable-build@sha256:12fd4c0a0790f0fc41ef74b0cdb6bccc167ba6137eb1adb749bac649481c86bd \
  https://github.com/Lerrera/foreverink
```

`--base-image` names the image of Solana 4.3.0, the same image that `[workspace.metadata.cli]` selects. The command stores it with the other build arguments. The OtterSec servers use these arguments, and they can run an older `solana-verify` that does not know Solana 4.3.0. When you change the version in `Cargo.toml`, change this image too. `image_config.rs` in the `solana-verify` source gives the image of each version.

After each deploy, the upgrade authority records the verification on-chain:

1. Push the commit that you deployed.
2. Run the `verify-from-repo` command above with the wallet of the upgrade authority. When the hashes are the same, the command asks to write the build data to a PDA of the OtterSec verify program (`verifycLy8mB96wd9wqq3WDXQwM4oU6r42Th37Db9fC`). The build data is the repository, the commit, and the build arguments, `--arch v3` and `--base-image` included. Answer yes.
3. Send a remote job. The OtterSec server builds the commit again and compares the hash. Explorers show its result.

   ```bash
   solana-verify remote submit-job -u devnet \
     --program-id A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU \
     --uploader <upgrade authority>
   solana-verify remote get-status -u devnet --program-id A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU
   ```

Each upgrade changes the hash. Thus, do these steps again after each upgrade. If a Squads multisig holds the upgrade authority, `solana-verify export-pda-tx` makes the PDA transaction for the multisig. `solana-verify close -u devnet --program-id <program>` deletes the PDA and returns its rent.

### Program size

The program is 62 KB (63,016 bytes). The program data account adds 45 bytes. Its rent on mainnet is approximately 0.163 SOL (`solana rent 63061 -u mainnet-beta`). The release build optimizes for size (`opt-level = "z"` in `Cargo.toml`).

A deploy writes the program to a buffer account first. Thus, the deploy wallet needs approximately twice the rent at that time. The deploy returns the buffer rent. Each upgrade uses a buffer again.

The rent is a deposit. `solana program close` returns it. After a close, nobody can use the program address again.

### IDL

The IDL is in `idl/foreverink.json`. `idl/foreverink.ts` contains the TypeScript type of the IDL for the tests and the scripts.

The IDL is also on-chain, in the canonical `idl` account of the [Program Metadata program](https://gh.ali360.cloudns.ch/solana-program/program-metadata). Anchor 1.x keeps IDLs in the same place. Solana Explorer shows the IDL on the "Program IDL" tab of the program, and Codama can read it from there. The program code does not change. The IDL account is a separate account with its own rent (approximately 0.01 SOL for the compressed IDL).

To write the IDL on-chain, or to update it after a change, run this command. The upgrade authority of the program must sign:

```bash
npm run idl:publish -- devnet            # Or mainnet or localnet. A second argument sets the keypair.
```

The script needs the cluster name, because the tool otherwise uses the RPC of the Solana CLI config. After the write, the script reads the IDL back and compares it with the file. `npx program-metadata close idl <program> --rpc <url>` deletes the account and returns the rent.

No tool generates the IDL from the Rust code. When you change an instruction, an account, an event, or an error, change these files together:

1. The Rust code in `programs/foreverink/src/`.
2. `idl/foreverink.json`. A new discriminator is the first 8 bytes of `sha256("global:<instruction_name>")`, `sha256("account:<AccountName>")`, or `sha256("event:<EventName>")`.
3. `idl/foreverink.ts`: run `python3 scripts/idl-ts.py`. It writes the camelCase type of the IDL, the same as `anchor idl type`.
4. The app client: run `npm run codegen` in `app/`.
5. The on-chain IDL: after the upgrade, run `npm run idl:publish -- <cluster>` for each cluster.

The end-to-end tests use the IDL to call the program. Thus, they find most differences between the IDL and the program.

## Frontend

The app in `app/` is a static React site. It reads all data from a Solana RPC, and a Wallet Standard wallet signs the transactions. The app does not need a server, an indexer, or the DAS API.

To load the feed, the app finds all profiles with `getProgramAccounts`. Then it derives the post addresses and loads the posts with `getMultipleAccounts`.

### RPC limits

The app works with the free public RPC. That RPC counts the requests of each IP address in a window of 10 seconds. The Solana docs give 100 requests in total and 40 for one method. After the limit, the RPC answers HTTP 429 with `Retry-After: 10`. The RPC does not expose its rate-limit headers to browsers.

Thus, all requests of the app go through one limiter (`app/src/lib/rpc-budget.ts`):

- At most 80 requests in 10 seconds, at most 30 for one method, and at most 4 at the same time. The rest of the limit stays free for the wallet and for other tabs.
- A request that does not fit waits. After 10 seconds, it can go.
- After an HTTP 429, all requests wait 10 seconds, because the limit is for the IP address. After 3 refusals, the request fails with a clear message.
- When a request waits longer than 1 second, the page shows "Waiting for the RPC limit…" with a link to the settings, where the user can set a different RPC.

A feed page reads at most 1,000 posts (10 requests of 100 accounts) for any number of profiles. The page takes the newest posts of each profile, at most 20. If 1,000 posts cannot give one post to each profile, the profiles with the most posts go first. "Load older posts" reads the next page. Thus, opening the feed takes at most 12 requests: the config, the profiles, and at most 10 post requests.

The app uses path routes, for example `/post/<address>`. Thus, the host must answer each path that is not a file with `index.html`. On Cloudflare, `app/wrangler.jsonc` does that (`"not_found_handling": "single-page-application"`). The site must be at the root of its domain. Old links with a hash, for example `/#/post/<address>`, still work: the app changes them to the path.

The app uses `@solana/kit` plugin clients and a client that Codama generates from the IDL. It sends v1 transactions. For a wallet that cannot sign v1, it uses v0 or legacy transactions. All foreverink transactions fit in 1232 bytes.

```bash
cd app
npm install
npm run codegen   # Generates the typed client in src/generated/ from idl/foreverink.json.
npm run dev       # Starts a development server.
npm test          # Runs the tests of the RPC limiter and the feed plan.
npm run build     # Makes the static site in app/dist/.
```

Set these values in `app/.env` before the build. Copy `app/.env.example` to start:

| Variable | Default | Description |
|---|---|---|
| `VITE_RPC_URL` | `http://127.0.0.1:8899` | The default RPC. Users can change it in the settings of the app. |
| `VITE_CHAIN` | `solana:localnet` | The Wallet Standard chain, for example `solana:devnet`. |

Copy `app/dist/` to any static host. The build uses relative paths. Thus, it works from any folder.

### Smoke test

The smoke test runs the library of the app against a local validator. It signs with keypairs instead of a wallet. It creates profiles, posts, a reply, a transfer, a withdrawal of earnings, a profile move, and a burn.

1. Start a validator with the two programs. Use the same keypair as the upgrade authority and as the mint, because `initialize` checks the upgrade authority:

   ```bash
   solana-test-validator --reset \
     --mint <admin address> \
     --upgradeable-program A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU target/deploy/foreverink.so <admin keypair> \
     --bpf-program CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d tests/fixtures/mpl_core.so
   ```

2. Run the smoke test:

   ```bash
   cd app
   ADMIN_KEYPAIR=<admin keypair> npm run smoke
   ```

## Costs

The end-to-end tests measured the compute units on a local validator. The rent values are mainnet values from `solana rent`:

| Operation | Compute units | Cost for the user |
|---|---|---|
| `create_post`, 41 characters | 58,759 | 0.0012 SOL rent and 0.0015 SOL Core fee |
| `create_post`, 500 bytes | 87,863 | 0.0024 SOL rent and 0.0015 SOL Core fee |
| `create_post`, 500-byte reply with an image | 106,486 | 0.0026 SOL rent and 0.0015 SOL Core fee. The transaction is 1150 of 1232 bytes. |

The compute units change from run to run. The test wallets are random, so the search for the bump of the post PDA takes a different number of tries, and each try costs about 1,500 CU. The check that the parent of a reply is not a reply costs about 1,100 CU.

An image adds a URI of about 64 bytes to the post: about 0.00017 SOL of rent. The upload to Arweave is free.

Metaplex Core adds a create fee of 0.0015 SOL to each new asset. This fee is not rent. Core keeps it in the asset account until Metaplex collects it.

## Known limits (v1)

- **Rate of new posts:** Core writes to the collection account at each mint, because it counts the assets in the collection. Thus, the network processes new posts one at a time through this account. The estimated limit is several hundred posts per second. If the protocol reaches this limit, divide the posts between more collections.
- **Images:** The image depends on Arweave and on the gateway in `uri_prefix`. If the gateway goes offline, the files stay on Arweave under the same id, but the post links to that gateway. Posts from before the image upgrade have no image. Turbo can change its free size. An image above that size fails to upload, and then the post fails.
- **Feed size:** The app reads all profiles with `getProgramAccounts`. A feed page then reads at most 1,000 posts (see [RPC limits](#rpc-limits)). With more than 1,000 profiles, the first page shows one post of the profiles with the most posts, not the newest posts of all profiles. A `last_post_at` field in the profile, a DAS feed, or an indexer is the next step.
- **Replies:** A reply can answer a post, but not another reply. Thus, a thread has one level. The app shows only the replies in the posts that it loaded. To show all replies to a post, a client needs an indexer. A future indexer will read the `PostCreated` events.

## Open decisions

- The holder of the program upgrade authority. Recommendation: use a Squads multisig first. Then make the program immutable.
- The price and the split of paid likes, when a later version adds them.
- A platform token. v1 does not include a token. Get legal advice before you add a token.

## License

foreverink is licensed under the [Apache License 2.0](LICENSE). This applies to the program, the app, the scripts, and the tests.
