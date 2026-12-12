#!/usr/bin/env bash
# Copies the Metaplex Core program from mainnet. `anchor test` loads it into the local validator.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p tests/fixtures
solana program dump -u mainnet-beta CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d tests/fixtures/mpl_core.so
echo "wrote tests/fixtures/mpl_core.so"
