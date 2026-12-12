#!/usr/bin/env bash
# Writes idl/foreverink.json on-chain, into the canonical "idl" account of the Program Metadata
# program. Anchor 1.x keeps IDLs in the same place. Explorers and Codama read the IDL from there.
#
# The upgrade authority of the program must sign. Then the account is canonical.
# A second run updates the account. The rent of the account is a deposit:
# `npx program-metadata close idl <program> --rpc <url>` returns it.
#
# Without --rpc, the tool uses the RPC of the Solana CLI config, and that can be mainnet.
# Thus, this script needs the cluster name.
#
# Usage: npm run idl:publish -- <devnet|mainnet|localnet> [keypair]
set -euo pipefail
cd "$(dirname "$0")/.."

case "${1:-}" in
  devnet) rpc="https://api.devnet.solana.com" ;;
  mainnet) rpc="https://api.mainnet-beta.solana.com" ;;
  localnet) rpc="http://127.0.0.1:8899" ;;
  *)
    echo "Usage: npm run idl:publish -- <devnet|mainnet|localnet> [keypair]" >&2
    exit 1
    ;;
esac
keypair="${2:-$HOME/.config/solana/id.json}"
program="$(node -p 'require("./idl/foreverink.json").address')"

echo "Writing the IDL of $program to $1 ($rpc)."
npx program-metadata write idl "$program" idl/foreverink.json \
  --format json --rpc "$rpc" --keypair "$keypair"

# Read the IDL back and compare it with the file.
fetched="$(mktemp)"
trap 'rm -f "$fetched"' EXIT
npx program-metadata fetch idl "$program" --rpc "$rpc" --output "$fetched"
node -e '
  const fs = require("fs");
  const [file, fetched] = process.argv.slice(1).map((path) => JSON.parse(fs.readFileSync(path, "utf8")));
  if (JSON.stringify(file) !== JSON.stringify(fetched)) {
    console.error("The on-chain IDL is different from idl/foreverink.json.");
    process.exit(1);
  }
  console.log("The on-chain IDL is the same as idl/foreverink.json.");
' idl/foreverink.json "$fetched"
