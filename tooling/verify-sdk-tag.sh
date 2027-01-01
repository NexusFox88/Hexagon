#!/usr/bin/env bash
set -euo pipefail
version=${1:?Expected SDK version}
tag="sdk-v$version"
commit=$(git rev-parse --verify "refs/tags/$tag^{commit}")
if [[ ${GITHUB_EVENT_NAME:-} == release && ${GITHUB_REF:-} == refs/tags/sdk-v* ]]; then
  [[ "$GITHUB_REF" == "refs/tags/$tag" && "$GITHUB_SHA" == "$commit" ]]
fi
test "$(gh release view "$tag" --json tagName,isDraft,isPrerelease --jq 'select(.isDraft == false and .isPrerelease == false) | .tagName')" = "$tag"
