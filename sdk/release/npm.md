# SDK and installer releases

## Check a release without publishing

Use a checkout with the SDK tag and its history, the lockfile dependencies installed with `npm ci`, Node 24, Python 3.11+ with venv, PostgreSQL server tools and an authenticated GitHub CLI. Run the tests as a regular user. From the repository root run

```sh
npm run release:sdk:check
```

The command reads the current SDK version, downloads the three GitHub assets, verifies the tagged source, prepares the scoped npm package and checks both registries. It never uploads files. The last step installs the available SDKs and exercises disconnects, lost receipts and process and database restarts. A missing registry artifact is reported explicitly. The fallback for that ecosystem is the approved GitHub archive.

| Output | Meaning |
| --- | --- |
| npm `skip` | This reviewed version already exists. A newer latest version stays in place. |
| npm `publish` | The stable version is eligible for an upload. The local check only simulates publishing. |
| PyPI `missing=` | Both expected file digests are present. |
| PyPI `missing=<files>` | The listed distributions still need to be uploaded. |
| Nonzero exit | Resolve the conflict or failed check before publishing. |

To require both public registries, run `bash tooling/verify-release-consumer.sh registries`. This mode fails if either registry is incomplete. Use `npm` to pair the npm package with the GitHub wheel, `pypi` to pair PyPI with the GitHub Node archive or `github` for the original archives.

## Prepare a stable SDK release

1. Set the matching Python and TypeScript SDK versions. Update the installation guide, the approved GitHub SDK tag and the corresponding manifest path in release-policy.json. Product versions and SDK versions are independent.
2. Review the wheel, source archive and Node archive together. Save the three file checksums in `sdk/release/X.Y.Z.sha256`. The reviewed SDK must match the source at `sdk-vX.Y.Z`. The checker compiles that source using the checked-out TypeScript toolchain. Keep the tag on main and fetch tags in CI.
3. Run `bash tooling/prepare-npm-sdk.sh DIRECTORY --review` against the reviewed Node archive. Inspect the scoped transformation before recording its printed tar digest in `sdk/release/npm-X.Y.Z.tar.sha256`. The command prints a candidate only. Run the same command without `--review` to enforce the digest and compare the installed modules and license. Keep the original compressed checksums for reference. The tar digest covers all entries and file modes across packers with different gzip headers.
4. Attach the three approved files to the draft SDK release. Publish the stable GitHub release only when approved. Never replace an existing public version to fix different bytes.

## npm

[Sync npm SDK](../../.github/workflows/publish-npm.yml) handles stable GitHub releases tagged `sdk-vX.Y.Z` or `vX.Y.Z`. The GitHub archive keeps its original package name. The npm package is `@hexagon_ai/sdk`. Configure npm Trusted Publishing for NexusFox88/Hexagon, workflow `publish-npm.yml`, environment `npm`. Only the publishing job requests OIDC. Manual runs on main default to preview. Set `publish` to retry a missed event, including releases created using the workflow repository token.

A failed upload enters read-only reconciliation. A mismatch, deprecated version or stale latest tag cannot pass silently. The public consumer job also runs on a matching retry. If only this job fails, rerun it without starting another upload.

## PyPI

[Publish reviewed SDK files](../../.github/workflows/publish-sdk.yml) verifies stable SDK releases. PyPI upload remains a separate manual decision on main. Configure a PyPI trusted publisher for NexusFox88/Hexagon, workflow `publish-sdk.yml`, environment `pypi` and project `hexagon-agent-sdk`. Select `publish_python` only for an approved upload. The GitHub and npm approvals cover their own channels.

Run `python3 testing/sdk_release/pypi_sync.py` to inspect the version without staging anything. A partial release stages only missing files and rechecks both digests after the upload. Conflicting, unexpected and yanked files stop the workflow. After an uncertain response, check the inventory before retrying. The public consumer job must pass before treating a PyPI release as verified.

## Linux

[BoxLite Linux](../../.github/workflows/boxlite-linux.yml) builds and attests the installer on the existing build path. Publishing a stable product release tagged `vX.Y.Z` triggers a separate public installation check. Attach the archive, installer and their checksum files before publishing. Each executable asset must have a GitHub build attestation from this workflow at the tag commit. The runner verifies the release digests and provenance before executing the installer, then checks the installed version, real inference, recovery, upgrades and rollback. The upgrade baseline is pinned in `tooling/boxlite-linux-model.sh`.

To verify an existing public release manually, run the workflow on main with the release tag and both SHA-256 pins. Leaving both pins blank selects a new build. For a read-only download and provenance check without running Linux, use `bash tooling/check-linux-release.sh vX.Y.Z NEW_DIRECTORY` with the product tag fetched and origin/main up to date.
