#!/usr/bin/env bash
# Builds the program, starts a local validator with foreverink and Metaplex Core,
# and runs the end-to-end tests. The validator stops when the tests stop.
#
# The wallet in ANCHOR_WALLET (default: ~/.config/solana/id.json) is the upgrade authority
# of the program and the payer of the tests. The validator gives it SOL.
set -euo pipefail
cd "$(dirname "$0")/.."

PROGRAM_ID=A6oghkdCr626usr2VaC3qfeGkRemefNURZDogr3F39JU
MPL_CORE_ID=CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d
RPC_URL=http://127.0.0.1:8899
WALLET="${ANCHOR_WALLET:-$HOME/.config/solana/id.json}"

if [ ! -f tests/fixtures/mpl_core.so ]; then
  echo "tests/fixtures/mpl_core.so does not exist. Run: npm run fixtures" >&2
  exit 1
fi
if [ ! -f "$WALLET" ]; then
  echo "No wallet at $WALLET. Run solana-keygen new, or set ANCHOR_WALLET to a keypair file." >&2
  exit 1
fi

cargo-build-sbf --manifest-path programs/foreverink/Cargo.toml

solana-test-validator --reset --quiet --ledger test-ledger \
  --mint "$(solana-keygen pubkey "$WALLET")" \
  --upgradeable-program "$PROGRAM_ID" target/deploy/foreverink.so "$WALLET" \
  --bpf-program "$MPL_CORE_ID" tests/fixtures/mpl_core.so >/dev/null 2>&1 &
VALIDATOR_PID=$!
trap 'kill "$VALIDATOR_PID" 2>/dev/null; wait "$VALIDATOR_PID" 2>/dev/null || true' EXIT

for _ in $(seq 60); do
  if solana -u "$RPC_URL" cluster-version >/dev/null 2>&1; then break; fi
  if ! kill -0 "$VALIDATOR_PID" 2>/dev/null; then
    echo "The validator stopped. See test-ledger/validator.log." >&2
    exit 1
  fi
  sleep 1
done

# Node 22.6 and later can strip TypeScript types. Mocha then loads the tests as ES modules.
# The tests need ts-node and CommonJS. Thus, turn off the type stripping if Node has it.
if node --no-experimental-strip-types -e "" >/dev/null 2>&1; then
  export NODE_OPTIONS="${NODE_OPTIONS:-} --no-experimental-strip-types"
fi
ANCHOR_PROVIDER_URL="$RPC_URL" ANCHOR_WALLET="$WALLET" \
  npx ts-mocha -p ./tsconfig.json -t 1000000 'tests/**/*.ts'
