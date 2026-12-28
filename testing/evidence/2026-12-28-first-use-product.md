# First use in the Hexagon Console

2026-12-28 · [Product plan](../../docs/plans/2026-12-28-first-use-product.md) · [Linux v0.1.0 acceptance](2026-12-28-linux-v0.1.0.md)

The measurements below describe the earlier Apple Silicon candidate and local development checks.

## On-device review with no cloud account or model key

The Apple Silicon candidate used a real BoxLite VM, Pi 1.5.2 and Ollama on loopback with `qwen3:4b-instruct`. The approximately 2.5 GB model took about 24 minutes to download on this network. This time alone exceeds the five-minute target. No new cloud sandbox account or model API key was used on this path.

- The first browser run after the download took 69.64 seconds from navigation to receipt. It returned the right operator but described the policy incorrectly. After measured boundary inputs were added, another report suggested `<` and omitted the file name. Its quality check failed. Both sessions were closed. Successful file transfer alone is insufficient.
- The final Console runs the built-in function directly for three inputs. It evaluates six fixed comparisons against the expected totals. Only `subtotal >= 5000` passed all three. The computed results are shared with the model and shown separately above its original report. This is an assisted review with test evidence, not an unaided coding benchmark. File integrity and semantic correctness are distinct. Custom uploads do not execute in the browser, and matching a filename alone cannot trigger the reference results.
- On the last packaged run, with the model already loaded, `testing/browser/boxlite-first-use.py` measured **17.14 s** from navigation to a readable result. It dropped an accepted HTTP 202 response, recovered the original Run, counted one submission, verified all three displayed rows and the tested comparison, downloaded the report, closed the VM and reloaded it from history. The raw report named `shipping.js` line 4, the expected 5,000 cents, the actual 5,499 cents and the fix `>=`. The report contains a prose regression suggestion. It is not an executable test suite.
- The installed Python wheel and npm package read back the closed Run through the generated code. Both files matched the browser download byte for byte. All four local Qwen sessions were confirmed closed. A separate blank workspace was opened using the local preview command. The unmodified Console URL reached the review page, found the model and left consent unchecked at 1350px Chinese light and 390px English dark.

| Subtotal in cents | Expected | Before | With the tested change |
| ---: | ---: | ---: | ---: |
| 4,999 | 5,498 | 5,498 | 5,498 |
| 5,000 | 5,000 | 5,499 | 5,000 |
| 5,001 | 5,001 | 5,001 | 5,001 |

## Other completed checks

| Check | Observation |
| --- | --- |
| Real model and local sandbox | Opened the Console in a workspace with an existing dedicated MiniMax Messages connection. The agent read the built-in `shipping.js` in a real BoxLite VM. The report identified line 4, the 5,000-cent boundary and the erroneous 499-cent fee. It included a fix and regression cases. The browser reloaded mid-run. The report was verified at 51.53 s from opening the page with dependencies and model access ready. |
| Result retention | Closed the real-model session in the Console. Reloading showed the verified report and confirmed removal. Executed the generated Python and TypeScript readers after closure. `cmp` confirmed both downloads matched the browser file. |
| Real cloud regression | Ran `examples/documentation/first-session.py` and `examples/documentation/first-session.ts` separately against the existing Vercel test connection with provider-native credentials. Each recovered the original run from an event cursor, validated a real exported file, closed the session and verified the same bytes after closure. Both journals ended at `closed_and_retention_checked`. This is the documentation journey, not a full cloud provider matrix. |
| Native recovery | `npm run verify:boxlite:native` recovered an interrupted idle Runtime in the original VM and checked detached recovery, ownership, binary files, Runtime authentication and cleanup. |
| Regression suites | `npm run verify` with a private test database passed 389 tests in 120 files including source language, Console UI contract and both catalogs. `npm run verify:packages` passed 7 tests across 4 files, with the package verification result `verified`. |

## Real VMs with a controlled model server

A local test endpoint provided predetermined Chat Completions tool calls. These checks measure orchestration, transport and retention. They do not measure reasoning quality.

- Started from an empty local workspace, discovered the model, approved access, created and verified both connections, uploaded the file and observed the task after a reload. The guest reached the loopback server through BoxLite. Two independent tasks also completed from the same custom snapshot. Each had its own run, report, close action and retained download.
- Intercepted the acknowledgement of a successful `POST /sessions/:id/runs`. Exactly one submission received HTTP 202. The browser discarded that response and reconciled the original request after refresh. It read the original result and closed the session. A packaged repeat took 22.78 s from page open through report verification. A separate test covered partial submission failure.
- Copied both fresh-run programs from the page and executed them in separate clean directories with the local SDKs. For each language `--start` produced a report. A second start failed on exclusive journal creation. `--resume` retrieved identical bytes after moving the first download and `--close` confirmed cleanup. TypeScript strict checking passed.
- Chrome at 1280 and 390 pixels, English light and Chinese dark at each width. Checked keyboard selection, Escape dismissal, text import, secret rejection, drag and drop, removal, draft retention on refresh, cleared consent, navigation and horizontal overflow. The same checks ran against source and an extracted macOS bundle.

## Installer and package evidence

- Linux x86_64 bootstrap and sibling installer built locally. `release:check` returned 543 payload files with no findings. Its public release gates remain open. Both archive and installer checksums passed.
- `bash testing/boxlite-installer.sh` ran on macOS with Linux platform identification and a file-lock shim. Fixture archives covered an unrelated existing command, checksum rejection, failed candidate, running-service refusal, upgrade, rollback, symlink rejection, removal with workspace retained and an interrupted download resumed from byte 20. This does not certify Linux KVM or Linux installation on this revision.
- Apple Silicon packaging, SHA-256 verification, fresh extraction and startup passed. These local artifacts are unsigned and unnotarized. An earlier archive in this iteration started in a fresh HOME. The launcher recorded the guest ready at 10.3 s and PostgreSQL ready at 12.9 s, excluding download and extraction. The service reported its URL after these steps.
- The Linux workflow now runs the managed installer and the existing CLI and dual SDK tests through the installed entry point. The [later Linux release record](2026-12-28-linux-v0.1.0.md) covers the remote workflow and public downloads.

### Local candidates

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| `hexagon-macos-arm64.tar.gz` | 262,250,803 | `4a58190093235895fe4a793ab3af9fa2f958cfb93ed238806cbce338e3a035f5` |
| `hexagon-boxlite-linux-x64.tar.gz` | 2,023,585 | `416f684c0f09fdb05e8c2a188a392b45a4d4c7aa86da4e9502357d7edc905bcb` |
| `install.sh` | 6,439 | `5be05e960bcf50bb8bca4cf7fbb1b0d7840a951e3d9d2fb4ad2dbbb1c82ddea7` |

## Reproduction and privacy

Use a private test workspace. The layout-only check does not initiate inference. For a real review, first start a trusted local model server with tool support and pass its exact model ID. The second command intentionally discards one accepted response.

```sh
python3 testing/browser/boxlite-first-use.py --channel chrome --base http://127.0.0.1:8787
python3 testing/browser/boxlite-first-use.py --channel chrome --base http://127.0.0.1:8787 --run-local-model qwen3:4b-instruct --drop-ack
```

The script requires Python Playwright and a local browser. The launcher's port may differ. Keep optional `--evidence` output in an ignored private directory. Receipts, SDK journals, logs and local browser screenshots remain under `.local/first-use` and `.local/boxlite-dev`. No user project was submitted to the model.

## Scope of the original local check

The configured-workspace timer excludes download, installation and model preparation. See the [Linux release record](2026-12-28-linux-v0.1.0.md) for the separate public package checks. Independent first-time user observations and macOS signing and notarization remain open.

## Local demonstration on the development Mac

The ignored `.local/first-use/Preview.command` starts the Apple Silicon candidate and the private Ollama cache in a separate demonstration workspace. It does not install a login item. To stop both services, run `.local/first-use/Preview.command stop` from the repository root. Stop, restart, model detection and the unchecked primary action were verified in Chrome. The helper is specific to this machine and requires its existing Ollama application. The model cache is separate from the distributable package.
