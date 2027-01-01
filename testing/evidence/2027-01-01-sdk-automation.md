# SDK 0.3.1 preflight

Two independent candidate builds produced byte-identical GitHub files and scoped tar digests. The approved manifests are in sdk/release. Both Python files passed twine check --strict.

- npm run verify passed 439 tests across 128 files with a disposable PostgreSQL database.
- npm run verify:packages passed 28 tests across seven files.
- python3 -m unittest discover -s testing/sdk_release passed 16 tests including joint failure reporting, correlation by release identity, tag mismatch rejection and default installation integrity checks.
- The source language, npm decision and release audit suites passed 13 checks. actionlint passed the four SDK workflows.
- npm run release:check -- --npm-sdk reported no findings or npm blockers. The global distribution policy remains separate.
- Before publication, npm run release:sdk:status returned nonzero and identified the previous 0.3.0 on all three channels. This is the expected negative check for an unpublished release.

The [release health workflow](https://github.com/NexusFox88/Hexagon/actions/workflows/sdk-health.yml) records the separate online acceptance result for each published SDK. The local preflight does not exercise registry uploads.
