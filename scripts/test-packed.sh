#!/bin/sh
# Packs the module, installs the tarball into a fresh project next to WDK Core and
# both EVM wallets (as a host app would), checks that the install shares one copy of
# the wallet packages, then runs the main flow (tests/packed/main-flow.js) with the
# given runtime: `node` or `bare` (bare 1.37 or newer, installed into the project).
#
# The main flow needs ZERION_API_KEY and LIVE_QUOTE_ADDRESS (see .env.example).
# PACKED_CHECK_ONLY=1 stops after the dependency check: no API key, no network
# calls besides the npm install.
set -eu

runtime=${1:-node}
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

tarball=$(cd "$root" && npm pack --silent --pack-destination "$work")

cd "$work"
npm init -y >/dev/null
npm pkg set type=module >/dev/null
npm install --silent --no-audit --no-fund "./$tarball" @tetherto/wdk @tetherto/wdk-wallet-evm @tetherto/wdk-wallet-evm-erc-4337 "bare@>=1.37"
cp "$root/tests/packed/main-flow.js" .

# This module and WDK Core must share the host's copy of @tetherto/wdk-wallet, and
# this module must use the host's EVM wallets instead of bringing its own.
status=0
nm=node_modules
for nested in \
  "$nm/wdk-protocol-swidge-zerion/$nm/@tetherto/wdk-wallet" \
  "$nm/@tetherto/wdk/$nm/@tetherto/wdk-wallet" \
  "$nm/wdk-protocol-swidge-zerion/$nm/@tetherto/wdk-wallet-evm" \
  "$nm/wdk-protocol-swidge-zerion/$nm/@tetherto/wdk-wallet-evm-erc-4337"; do
  if [ -d "$nested" ]; then
    echo "[packed] FAIL: nested copy $nested ($(node -p "require('./$nested/package.json').version"))" >&2
    status=1
  fi
done

# Copies nested under other packages (e.g. a wallet) are reported, not failed.
echo "[packed] copies of @tetherto/wdk-wallet in the install:"
find "$nm" -type d -path '*node_modules/@tetherto/wdk-wallet' | while read -r dir; do
  echo "  $dir ($(node -p "require('./$dir/package.json').version"))"
done

[ "$status" -eq 0 ] || exit 1
echo "[packed] dependency check passed"

[ "${PACKED_CHECK_ONLY:-}" = 1 ] && exit 0

case "$runtime" in
  node) node main-flow.js ;;
  bare) npx bare main-flow.js ;;
  *) echo "Unknown runtime: $runtime" >&2; exit 1 ;;
esac
