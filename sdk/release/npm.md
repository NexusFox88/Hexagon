# Publishing the TypeScript SDK

Publishing a stable GitHub release tagged `sdk-vX.Y.Z` or `vX.Y.Z` runs
[Sync npm SDK](../../.github/workflows/publish-npm.yml). The tag commit must be
on main. The SDK version comes from sdk/typescript/package.json. A product tag
does not renumber the SDK. Drafts and prereleases do not publish to latest.

For a new SDK version, update the SDK version, the GitHub SDK approval tag
and manifest in release-policy.json and the reviewed sdk/release/X.Y.Z.sha256.
Attach the matching hexagon-agent-sdk-X.Y.Z.tgz to the draft SDK release
before publishing it. Existing GitHub downloads and PyPI keep their names.
The workflow verifies the GitHub digest, repacks the SDK as @hexagon_ai/sdk,
checks both imports and compares the installed code to the original.
The npm scope requires both GitHub archive review and npm review. Revisit
the npm review when the package layout, dependencies or transformation change.

The npm trusted publisher must allow direct publishing from NexusFox88/Hexagon,
workflow publish-npm.yml, environment npm. No npm token is required.
Run the workflow on main without publish for a preview. Enable publish to
retry a missed event, including a release created with GitHub Actions'
GITHUB_TOKEN. A matching published SHA-512 skips the upload. When gzip bytes differ, the registry tarball must match its published
SHA-512 and decompress to exactly the same tar stream. Changed contents
or a downgrade fail. For a conflict, review the artifacts and issue
a new SDK version. Never overwrite an existing release.
