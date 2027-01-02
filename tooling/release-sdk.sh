#!/usr/bin/env bash
# Run with a maintainer's gh session. A workflow token cannot cascade release events.
set -euo pipefail
version=$(node tooling/npm-sync.mjs version)
tag="sdk-v$version"
repo=NexusFox88/Hexagon
dir=${1:-.local/sdk-$version}
[[ $# -le 1 && -z ${GITHUB_ACTIONS:-} ]] || exit 2
test "$(gh repo view --json nameWithOwner --jq .nameWithOwner)" = "$repo"
sha=$(git rev-parse HEAD)
test "$(gh api "repos/$repo/branches/main" --jq .commit.sha)" = "$sha"
git diff --exit-code HEAD --
existing=$(git ls-remote --tags origin "refs/tags/$tag")
if [[ -n "$existing" ]]; then
  echo "Tag $tag exists. Inspect the existing release instead of recreating it." >&2
  exit 1
fi
if [[ ! -e $dir ]]; then bash tooling/build-sdk.sh "$dir"; fi
node --import tsx tooling/check-sdk-archives.ts "$dir/files" --candidate
bash tooling/verify-release-consumer.sh candidate "$dir/files"
npm run release:check -- --npm-sdk
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$dir/files/hexagon-agent-sdk-$version.tgz" "$work/"
bash tooling/prepare-npm-sdk.sh "$work"
node tooling/npm-sync.mjs check "$work"
python3 testing/sdk_release/pypi_sync.py
bash tooling/sdk-notes.sh > "$dir/notes.md"
gh release create "$tag" --repo "$repo" --target "$sha" --latest=false \
  --title "Hexagon SDK $version" --notes-file "$dir/notes.md" "$dir/files/"*
