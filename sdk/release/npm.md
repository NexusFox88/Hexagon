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

## Reproduce a refund that commits after the caller times out

From a clean checkout with the prerequisites above, build both clients and
run the same consumer as the [Verify job](../../.github/workflows/verify.yml).

```sh
npm run release:sdk:build -- .local/t07
bash tooling/verify-release-consumer.sh candidate .local/t07/files
```

Use a new output directory for each build. No provider account is involved.
The [T07 test](../../testing/sdk_release/t07.py) runs three synthetic orders
against the [pinned ARB shop](../../testing/sdk_release/arb_recovery_lab/).
It starts a 500 ms HTTP read deadline only after SQLite has opened the insert.
A second Python caller can write, but its same-key retry must stay pending
until the transaction commits. The next lookup must return `done`. The
installed TypeScript client independently checks the transition from
`active` to `applied`. Each row must show one writer call and one refund.
The timer is an observation, not a latency target.

The candidate workflow and local release command run this before publishing.
The PyPI and npm workflows repeat the check before granting publish access,
using the GitHub pair and the scoped npm tarball respectively. The joint
health check repeats it with the actual registry installs. These checks
exercise a specific failure mode and do not assign a benchmark score.

## Ship a stable SDK version

The approval point is one stable GitHub release tagged `sdk-vX.Y.Z`. A main push builds a candidate when version metadata or checksums change. It has no upload credentials for either registry. Product tags still use their own version sequence.

1. Set matching versions in the Python and TypeScript SDKs, the install guide and the GitHub SDK section of release-policy.json. Include a short user-facing change description in `sdk/release/X.Y.Z.md`. Fetch tags before building the notes.
2. Run `npm run release:sdk:build` with the lockfile dependencies installed. The [candidate workflow](../../.github/workflows/sdk-candidate.yml) can also build the files from main. Use an empty output directory for each build. Inspect the package payloads and scoped transformation. Keep the exact reviewed files. A build on another OS may have different compressed bytes.
3. Copy the two reviewed checksum manifests from the candidate directory to `sdk/release/`. Update the wheel hash in the install guide. Merge these changes into main and check CI. The build command cannot change an approval.
4. From the clean main commit run `npm run release:sdk` with an authenticated maintainer's GitHub CLI. It defaults to `.local/sdk-X.Y.Z`, building if absent. Pass a downloaded candidate directory with `npm run release:sdk -- DIRECTORY`. It audits the three files against HEAD, checks both registries, generates install commands, SDK change history, a compare link and checksums, then publishes one release without replacing the latest product installer. The GitHub Actions repository token cannot trigger the downstream release workflows. For a UI release use the same three files under `files/` and the generated notes.
5. Open [SDK release and registry health](../../.github/workflows/sdk-health.yml). The release run waits for both publisher runs on that exact tag and SHA. It checks the latest stable GitHub SDK, npm latest and PyPI defaults, downloads and verifies all files, then runs the two public clients against a disposable PostgreSQL cluster. Only a successful joint job completes the release.

## Monitoring and recovery

The same read-only check runs daily at 06:27 UTC and on manual dispatch from main. A version bump awaiting release will report a mismatch until published. Run `npm run release:sdk:status` locally to compare channels. The health workflow records individual channel results, links to publisher runs and failing steps in its job summary. It never uploads or repairs a release.

- [npm](../../.github/workflows/publish-npm.yml) trusts NexusFox88/Hexagon, workflow `publish-npm.yml`, environment `npm`. The public name is `@hexagon_ai/sdk`. Product releases also check the matching previously released SDK. An unscoped GitHub tarball is repacked under the scope and its decompressed tar must match the scoped manifest.
- [PyPI](../../.github/workflows/publish-sdk.yml) trusts the same repository, workflow `publish-sdk.yml`, environment `pypi`. Allow main and SDK tags in the environment. Only missing reviewed files go to `hexagon-agent-sdk`. Existing conflicts and yanked files stop publication.
- After an interrupted upload read the registry first. Correct the cause and rerun the failed jobs in the original workflow. Each publisher checks again before writing. Then rerun the joint check. For a missing release event use manual dispatch on main with `publish` for npm or `publish_python` for PyPI. Both default to preview. If the consumer alone fails, rerun that job. Never replace an existing tag or uploaded file to resolve mismatched bytes.

## Linux

[BoxLite Linux](../../.github/workflows/boxlite-linux.yml) builds and attests the installer on the existing build path. Publishing a stable product release tagged `vX.Y.Z` triggers a separate public installation check. Attach the archive, installer and their checksum files before publishing. Each executable asset must have a GitHub build attestation from this workflow at the tag commit. The runner verifies the release digests and provenance before executing the installer, then checks the installed version, real inference, recovery, upgrades and rollback. The upgrade baseline is pinned in `tooling/boxlite-linux-model.sh`.

To verify an existing public release manually, run the workflow on main with the release tag and both SHA-256 pins. Leaving both pins blank selects a new build. For a read-only download and provenance check without running Linux, use `bash tooling/check-linux-release.sh vX.Y.Z NEW_DIRECTORY` with the product tag fetched and origin/main up to date.
