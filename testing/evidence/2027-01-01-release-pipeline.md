# Release pipeline checks, 2027-01-01 UTC

These are local checks of proposed workflow changes against real public artifacts. No new upload, commit, tag, workflow dispatch or remote account change was performed.

## Existing release inventory

| Channel | Result |
| --- | --- |
| [GitHub SDK release](https://github.com/NexusFox88/Hexagon/releases/tag/sdk-v0.3.0) | The tag resolved to 84415a71aa2fef89f5390c9145ccc3c2d1013357. Three expected files were present. |
| [npm](https://www.npmjs.com/package/@hexagon_ai/sdk) | Version 0.3.0 matched the reviewed scoped archive. The previous [npm workflow](https://github.com/NexusFox88/Hexagon/actions/runs/53067085304) reported skip. |
| PyPI | The version-specific JSON endpoint returned HTTP 404. [Existing workflow](https://github.com/NexusFox88/Hexagon/actions/runs/52949054692) verified GitHub files and skipped the Python publisher. The registry result does not establish the account or trust configuration. |
| [GitHub product release](https://github.com/NexusFox88/Hexagon/releases/tag/v0.1.2) | Tag 497e625292808e247265df9c15ade1fc6ae4ecc4. The new downloader verified both asset digests, sidecar files and GitHub attestations for the Linux workflow and source commit. |

The reviewed inputs are recorded in [the SDK manifest](../../sdk/release/0.3.0.sha256) and [the npm tar manifest](../../sdk/release/npm-0.3.0.tar.sha256). The public package contains a scoped package name and revised README. Comparing the npm tarball to the unscoped GitHub .tgz digest is invalid.

| GitHub SDK asset | Bytes | Local result |
| --- | ---: | --- |
| [Python wheel](https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon_agent_sdk-0.3.0-py3-none-any.whl) | 33777 | Staged with the reviewed digest. The PyPI file is missing. |
| [Python source](https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon_agent_sdk-0.3.0.tar.gz) | 30290 | Staged with the reviewed digest. The PyPI file is missing. |
| [Node archive](https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon-agent-sdk-0.3.0.tgz) | 21054 | Matched release source and reviewed manifest. |

## Executed checks

- Reproduced the old archive check failing on hexagon/__init__.py when comparing the SDK release against later main. The revised check extracted the SDK tag and compiled the TypeScript sources. All three archives matched.
- npm run release:sdk:check passed. It reported npm skip and both Python files missing, then used the public npm package and GitHub Python wheel. The npm release audit returned zero findings and zero npm blockers. The wider distribution policy was unchanged.
- bash tooling/verify-release-consumer.sh npm and the github variant passed separately with an isolated PostgreSQL cluster. Both Python-first and Node-first tests passed lost receipts, process termination, database crash, claim fencing, cross-SDK recovery and mobile replay.
- python3 testing/sdk_release/pypi_sync.py --stage with a new temporary directory fetched only the two missing files. cmp matched both with the reviewed GitHub downloads. The strict registries consumer failed with incomplete PyPI release as expected. A staging check does not upload files.
- The new Linux verifier rejected a different expected commit, an incorrect installer pin and a prerelease tag. bash syntax checks passed for the five changed shell scripts. actionlint v1.7.12 passed all four changed workflows.
- npm run verify passed TypeScript checks and 439 tests across 128 files with a disposable database. npm run verify:packages passed 28 installed SDK checks across seven files. The release consumer Python unit suite passed nine tests, including partial PyPI recovery and conflict handling. The source-language suite passed.
- The local verification used Node 24.8.0 and npm 11.6.0 on macOS. A transient TLS EOF during a public download prompted bounded read retries. The npm and GitHub consumer runs then succeeded. Node printed an experimental SQLite warning.

## Outstanding production evidence

The new GitHub Actions event paths, issuer permissions, a fresh npm OIDC upload and the PyPI trusted publisher require live validation after deployment. Linux KVM execution in the [previous consumer run](https://github.com/NexusFox88/Hexagon/actions/runs/52996554082) predates these edits. No new Linux VM or provider/model test was run here. See [the release guide](../../sdk/release/npm.md) for the preview, recovery and publication paths.
