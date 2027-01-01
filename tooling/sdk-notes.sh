#!/usr/bin/env bash
set -euo pipefail
version=$(node tooling/npm-sync.mjs version)
tag="sdk-v$version"
previous=$(git tag --merged HEAD --sort=-version:refname --list 'sdk-v*' |
  grep -E '^sdk-v[0-9]+[.][0-9]+[.][0-9]+$' | grep -vxF "$tag" | sed -n '1p')
repo=https://github.com/NexusFox88/Hexagon
printf '## Hexagon SDK %s\n\n' "$version"
if [[ -s sdk/release/$version.md ]]; then
  cat "sdk/release/$version.md"
  echo
fi
if [[ -n "$previous" ]]; then
  printf '### Changes since %s\n\n' "$previous"
  git log --no-merges --format='- %s (%h)' "$previous..HEAD" -- sdk/python sdk/typescript
  printf '\n[Compare changes](%s/compare/%s...%s)\n\n' "$repo" "$previous" "$tag"
fi
printf '### Install\n\n```sh\npython -m pip install hexagon-agent-sdk==%s\nnpm install @hexagon_ai/sdk@%s\n```\n\n' "$version" "$version"
printf 'Registry packages appear after the [release checks](%s/actions/workflows/sdk-health.yml) run.\n\n' "$repo"
printf '### SHA-256 of the GitHub downloads\n\n```text\n'
cat "sdk/release/$version.sha256"
echo '```'
