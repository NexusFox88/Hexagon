#!/usr/bin/env bash
set -euo pipefail
version=${1:?Expected SDK version}
tag="sdk-v$version"
commit=$(git rev-parse --verify "refs/tags/$tag^{commit}")
if [[ ${GITHUB_EVENT_NAME:-} == release && ${GITHUB_REF:-} == refs/tags/sdk-v* ]]; then
  if [[ "$GITHUB_REF" != "refs/tags/$tag" || "$GITHUB_SHA" != "$commit" ]]; then
    echo "Release tag or commit does not match the SDK checkout" >&2
    exit 1
  fi
fi
test "$(gh release view "$tag" --json tagName,isDraft,isPrerelease --jq 'select(.isDraft == false and .isPrerelease == false) | .tagName')" = "$tag"
