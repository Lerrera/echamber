# echamber

echamber is a permanent public ledger on Solana. It is not a social network. All post data is on-chain.

A social network needs fast and free posts. echamber does not. Each post costs SOL: rent and the Metaplex Core fee (see [Costs](#costs)). This cost is the price of a permanent record.

Each post is a [Metaplex Core](https://developers.metaplex.com/core) NFT. The NFT keeps the post text on-chain. The protocol does not use IPFS, Arweave, or a backend server.

Users can transfer and sell posts like other NFTs. A resale royalty goes to the author profile.

v1 contains posts, replies, and profiles. It does not contain likes. Paid likes are planned for a later version.

## Open source

The program, this repository, and the app are open source. The program on Solana is the source of truth. The app is not. The app only reads the program and sends transactions to it.

Anyone can make a different website, app, bot, or indexer for the same posts with any Solana RPC. A new interface does not change the program or the posts.

## Design

| Data | Location |
|---|---|
| Post text, author, parent post, and time of creation | The Core **Attributes** plugin of the post. The plugin authority is `None`. Thus, nobody can change this data. |
| Resale royalty | The Core **Royalties** plugin of the post. It pays the author profile. |
| Post address | `PDA(["post", profile, index])`. A client can load the timeline of an author with `getMultipleAccounts`. The client does not need an indexer. |
| Global feed | One Core collection contains all posts: `PDA(["collection"])`. The app builds the feed from a plain RPC (see [Frontend](#frontend)). A DAS provider can also give the feed with `getAssetsByGroup(collection, sortBy: created)`. |
| Profile | `PDA(["profile", creator_wallet])`. The profile keeps the identity and the earnings of the author. The authority can move the profile to a new wallet in two steps: propose and accept. |

### Planned: paid likes

A later version adds paid likes with a program upgrade. `Config.reserved` has space for the like settings. Thus, the config does not need a migration.

### Instructions

| Instruction | Signer |
|---|---|
| `initialize` | The upgrade authority of the program. Run it one time. It creates the config and the collection. |
| `update_config`, `transfer_admin` | The admin |
| `create_profile` | Any wallet |
| `update_profile`, `propose_profile_authority`, `withdraw_earnings` | The profile authority |
| `accept_profile_authority` | The proposed new authority |
| `create_post(text)` | The profile authority. The maximum text length is 500 bytes. The optional `parent` account makes the post a reply. |

For transfers, sales, and burns, use the Metaplex Core instructions. Marketplaces support these operations with no changes.

## Development

The program uses [Pinocchio](https://github.com/anza-xyz/pinocchio), not Anchor. It keeps the Anchor wire format: 8-byte discriminators, Borsh data, Anchor error logs, and Anchor event CPIs. Thus, Anchor and Codama clients work with the IDL in `idl/echamber.json`.

### Tools

- Rust (rustup)
- Solana CLI (Agave) 4.x, with `cargo-build-sbf`
- Node 18 or later

To install the tools, use the installer in the Solana documentation: https://solana.com/docs/intro/installation. The project does not need the Anchor CLI.

### Build and test

Run these commands from the root of the repository:

```bash
npm install
npm run fixtures          # Copies the Metaplex Core program from mainnet into tests/fixtures/.
npm run build             # Builds target/deploy/echamber.so.
cargo test -p echamber    # Runs the Rust unit tests.
npm test                  # Builds the program, starts a local validator, and runs the end-to-end tests.
```

The Rust unit tests check the account layouts, the Core instruction data, the PDA constants, the text encoders, and the error logs.

`npm test` also shows the compute units and the rent per post. `solana-test-validator` uses an older and higher rent rate than mainnet. Thus, the local rent values are too high. It uses the wallet in `~/.config/solana/id.json` as the upgrade authority and the payer. If this file does not exist, create a wallet with `solana-keygen new`. You can also set `ANCHOR_WALLET=<keypair file>`.

### Deploy to devnet

```bash
npm run build
solana program deploy target/deploy/echamber.so --program-id target/deploy/echamber-keypair.json -u devnet
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com ANCHOR_WALLET=~/.config/solana/id.json npm run init
```

`npm run init` creates the config and the collection. The wallet must be the upgrade authority of the program.

The keypair in `target/deploy/echamber-keypair.json` sets the program address. Make a backup copy of this file. Git does not track it. If you lose the file before the first deploy, you lose the program address.

### Program size

The program is 55 KB. Its rent on mainnet is approximately 0.143 SOL (`solana rent 55429 -u mainnet-beta`). The release build optimizes for size (`opt-level = "z"` in `Cargo.toml`).

A deploy writes the program to a buffer account first. Thus, the deploy wallet needs approximately twice the rent at that time. The deploy returns the buffer rent. Each upgrade uses a buffer again.

The rent is a deposit. `solana program close` returns it. After a close, nobody can use the program address again.

### IDL

The program does not store its IDL on-chain. The repository publishes it in `idl/echamber.json`. `idl/echamber.ts` contains the TypeScript type of the IDL for the tests and the scripts.

No tool generates the IDL from the Rust code. When you change an instruction, an account, an event, or an error, change these files together:

1. The Rust code in `programs/echamber/src/`.
2. `idl/echamber.json`. A new discriminator is the first 8 bytes of `sha256("global:<instruction_name>")`, `sha256("account:<AccountName>")`, or `sha256("event:<EventName>")`.
3. `idl/echamber.ts`: run `anchor idl type idl/echamber.json -o idl/echamber.ts`, or edit the file by hand.
4. The app client: run `npm run codegen` in `app/`.

The end-to-end tests use the IDL to call the program. Thus, they find most differences between the IDL and the program.

## Frontend

The app in `app/` is a static React site. It reads all data from a Solana RPC, and a Wallet Standard wallet signs the transactions. The app does not need a server, an indexer, or the DAS API.

To load the feed, the app finds all profiles with `getProgramAccounts`. Then it derives the post addresses and loads the posts with `getMultipleAccounts`.

The app uses `@solana/kit` plugin clients and a client that Codama generates from the IDL. It sends v1 transactions. For a wallet that cannot sign v1, it uses v0 or legacy transactions. All echamber transactions fit in 1232 bytes.

```bash
cd app
npm install
npm run codegen   # Generates the typed client in src/generated/ from idl/echamber.json.
npm run dev       # Starts a development server.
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
     --upgradeable-program A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU target/deploy/echamber.so <admin keypair> \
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

Metaplex Core adds a create fee of 0.0015 SOL to each new asset. This fee is not rent. Core keeps it in the asset account until Metaplex collects it.

## Known limits (v1)

- **Rate of new posts:** Core writes to the collection account at each mint, because it counts the assets in the collection. Thus, the network processes new posts one at a time through this account. The estimated limit is several hundred posts per second. If the protocol reaches this limit, divide the posts between more collections.
- **Display in wallets:** Wallets look for an image URI. For previews in wallets, set `renderer_uri` to the URL of a renderer. The data stays on-chain in all cases.
- **Feed size:** The app reads all profiles with `getProgramAccounts`, and the last 20 posts of each profile. With many profiles, this read becomes slow. Some public RPCs also limit `getProgramAccounts`. A DAS feed or an indexer is the next step.
- **Reply threads:** The app shows only the replies in the posts that it loaded. To show all replies to a post, a client needs an indexer. A future indexer will read the `PostCreated` events.

## Open decisions

- The holder of the program upgrade authority. Recommendation: use a Squads multisig first. Then make the program immutable.
- The price and the split of paid likes, when a later version adds them.
- A platform token. v1 does not include a token. Get legal advice before you add a token.

## License

echamber is licensed under the [Apache License 2.0](LICENSE). This applies to the program, the app, the scripts, and the tests.
