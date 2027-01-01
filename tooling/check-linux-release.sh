#!/usr/bin/env bash
# Verify the public files before the runner executes the installer.
set -euo pipefail
repo=NexusFox88/Hexagon
tag=${1:?Expected a release tag}
out=${2:?Expected a new download directory}
archive=hexagon-boxlite-linux-x64.tar.gz
[[ "$tag" =~ ^v(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})$ ]] || exit 2
commit=$(git rev-parse --verify "refs/tags/$tag^{commit}")
git merge-base --is-ancestor "$commit" origin/main
if [[ -n ${EXPECTED_COMMIT:-} && "$commit" != "$EXPECTED_COMMIT" ]]; then
  echo 'Release tag does not match the event commit.' >&2
  exit 1
fi
release=$(gh api "repos/$repo/releases/tags/$tag")
jq -e --arg tag "$tag" '.tag_name == $tag and .draft == false and .prerelease == false' <<<"$release" >/dev/null
mkdir -p "$out"
cd "$out"
for file in install.sh "$archive"; do
  digest=$(jq -er --arg name "$file" '
    [.assets[] | select(.name == $name and .state == "uploaded") | .digest]
    | select(length == 1) | .[0] | select(test("^sha256:[a-f0-9]{64}$")) | ltrimstr("sha256:")
  ' <<<"$release")
  if [[ "$file" == install.sh ]]; then
    expected=${INSTALLER:-$digest}
    installer=$digest
  else
    expected=${EXPECTED:-$digest}
    payload=$digest
  fi
  if [[ "$digest" != "$expected" ]]; then
    echo "Release digest mismatch for $file" >&2
    exit 1
  fi
  base="https://github.com/$repo/releases/download/$tag"
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 3 -O "$base/$file" -O "$base/$file.sha256"
  echo "$digest  $file" | cmp - "$file.sha256"
  sha256sum -c "$file.sha256"
  gh attestation verify "$file" --repo "$repo" --source-digest "$commit" \
    --signer-workflow "$repo/.github/workflows/boxlite-linux.yml"
done
if [[ -n ${GITHUB_OUTPUT:-} ]]; then
  printf 'installer=%s\narchive=%s\ntag=%s\n' "$installer" "$payload" "$tag" >> "$GITHUB_OUTPUT"
fi
