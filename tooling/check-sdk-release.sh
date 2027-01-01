#!/usr/bin/env bash
# Read-only preflight for an existing GitHub SDK release.
set -euo pipefail
version=$(node tooling/npm-sync.mjs version)
mkdir -p .local
work=$(mktemp -d .local/sdk-preflight.XXXXXXXX)
trap 'rm -rf "$work"' EXIT
gh release download "sdk-v$version" --repo NexusFox88/Hexagon --dir "$work" --pattern 'hexagon*'
node --import tsx tooling/check-sdk-archives.ts "$work"
bash tooling/prepare-npm-sdk.sh "$work"
npm run release:check -- --npm-sdk
decision=$(node tooling/npm-sync.mjs check "$work")
echo "@hexagon_ai/sdk@$version: $decision"
if [[ "$decision" == publish ]]; then
  npm publish "./$work/hexagon_ai-sdk-$version.tgz" --ignore-scripts --dry-run --access public --registry=https://registry.npmjs.org/
fi
inventory=$(python3 testing/sdk_release/pypi_sync.py)
echo "PyPI hexagon-agent-sdk $version: $inventory"
case "$decision/$inventory" in
  skip/missing=) channel=registries ;;
  skip/*) channel=npm ;;
  publish/missing=) channel=pypi ;;
  publish/*) channel=github ;;
  *) exit 1 ;;
esac
echo "Running the $channel consumer checks. This preview does not publish."
bash tooling/verify-release-consumer.sh "$channel"
