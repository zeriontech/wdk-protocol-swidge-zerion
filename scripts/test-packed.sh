#!/bin/sh
# Packs the module, installs the tarball into a fresh project and runs the main
# flow (tests/packed/main-flow.js) with the given runtime: `node` or `bare`
# (bare 1.37 or newer, installed into the project).
set -eu

runtime=${1:-node}
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

tarball=$(cd "$root" && npm pack --silent --pack-destination "$work")

cd "$work"
npm init -y >/dev/null
npm pkg set type=module >/dev/null
npm install --silent --no-audit --no-fund "./$tarball" @tetherto/wdk @tetherto/wdk-wallet-evm "bare@>=1.37"
cp "$root/tests/packed/main-flow.js" .

# The tarball must dedupe @tetherto/wdk-wallet with WDK Core.
copies=$(npm ls @tetherto/wdk-wallet --all --parseable | grep -c 'node_modules/@tetherto/wdk-wallet$' || true)
echo "[packed] copies of @tetherto/wdk-wallet in the install: $copies"

case "$runtime" in
  node) node main-flow.js ;;
  bare) npx bare main-flow.js ;;
  *) echo "Unknown runtime: $runtime" >&2; exit 1 ;;
esac
