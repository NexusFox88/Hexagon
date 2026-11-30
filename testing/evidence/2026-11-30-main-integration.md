# Main integration checks — 2026-11-30

The user explicitly authorized committing and pushing all current product changes
to main, superseding the earlier task-specific no-publication instruction.
Distribution/package releases remain separate from this source push.

## Source and documentation

- Retained the remote repository's sanitized history and public identity checks.
  The integration commit is based on the fetched remote main, not the local
  pre-sanitization ancestry. No forced update is required.
- Removed the Developer Preview positioning from the English/Chinese READMEs,
  current support/security guidance, release-policy stage and campaign assets.
  The project is described as an open-source, self-hosted Agent control plane.
- Updated both changelogs and current support guidance with the November 29
  autonomous matrix and November 30 clean-installation journey. Historical
  failures and deferred unknown resources remain explicitly recorded.
- Kept distribution security/review/ownership gates; source publication does not
  imply package publication, a stable-release SLA or universal compatibility.

## Checks performed

- `npm run verify` with a dedicated test database: passed, 117 files / 376 tests,
  including TypeScript checking. The first full run exposed a stale CLI-stop test;
  it now verifies refusal of unverified process identities and successful owned
  shutdown even with active Runs. The complete suite then passed.
- Product documentation inventory and local link/fragment checks: passed.
- Public identity scan: passed. Staged source credential-signature/private-path
  checks found no matches; local credentials and operator evidence remain ignored.
- Source release scan: zero findings. The distribution review gates remain open.
- Campaign artwork regenerated from its copy source; asset checks passed for 164
  indexed SVGs and 144 dimension-checked PNGs. The revised release-wide image was
  visually inspected. No marketing website deployment was performed.

Real cloud execution was not repeated solely for this documentation/source push;
its exact scope remains in the linked dated journey and matrix records.


## Linux installation follow-up

The initial GitHub Verify run failed at `npm ci`, before tests: a pre-existing
Linux x64 optional cbor-extract lock entry contained only `optional: true`, without
a version or integrity. macOS installation skipped that foreign-platform entry.
Restored the exact 2.2.3 package metadata from the official npm registry and added
a regression check for every registry lock entry, including optional platforms.
An isolated npm 10.9.3 install with Linux/x64 selection then passed. This is
cross-platform dependency resolution, not a Linux runtime test; GitHub CI provides
the separate native Linux result.


The next Linux run reached the full suite and exposed missing `.local` parent
creation in three standalone generated-SDK test fixtures, plus a binary-transfer
fixture exceeding the default five-second budget while spawning repeated login
shells. The fixtures now create their own scratch parent. Binary transfer uses a
non-login shell, bounded per-command execution and a 30-second total test budget;
all file-byte and shell-argument-size assertions are retained.
