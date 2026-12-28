# Run your first agent on this computer

**Developer preview for x86_64 Linux and Apple Silicon macOS.** BoxLite runs Pi in a Linux VM on your computer. You need a model that can use tools. No cloud sandbox account is required.

## Review code in the Console

[Install the Linux package](#install-on-linux) or [build from source](#build-and-verify-from-source). The first review uses a small JavaScript function with a shipping fee at the wrong boundary.

1. Run `~/.local/bin/hexagon` after a managed installation, or `./hexagon` in the extracted bundle. In a graphical terminal it opens the local Console. For a headless start, use `./hexagon start` or set `HEXAGON_NO_OPEN=1`. Open the printed loopback address on this computer. Keep it private.
2. Open **Sessions → Run locally**. A new workspace opens the review directly. The sample asks whether a $50 purchase qualifies for free shipping. To use your own code, drop individual UTF-8 files or paste a named file at a time. Review the list before starting. The limit is eight files and 128 KiB combined. The basic credential filters can miss sensitive content. Never submit secrets or untrusted files.
3. Choose a verified model or look for a tool-capable OpenAI Chat Completions server on `127.0.0.1`, ports `11434` and `1234`. Discovery reads `/v1/models` without credentials. A new connection checks inference after confirmation. Leave the server running. Some servers forward requests externally. To use an HTTPS provider instead, select its API format, base URL, model ID and a dedicated key.
4. The guest can use the network and read the configured model key. The model can receive your files and task. The control plane persists connections, uploaded copies, runs and reports in your workspace. Review these boundaries and confirm. Adding test design starts a second task in another VM and can incur separate charges.
5. Follow the original run through **Sessions**. Closing a tab leaves it running. Keep the computer and service on. If you lose a response, check the session first. Avoid submitting a second review. Missing or corrupt reports require inspection in the session.
6. Read or download `review.md` and, if requested, `tests.md`. Verify the finding against the source. For the sample, the correct total at 5,000 cents is 5,000. Close each finished session to release its VM. This removes unexported guest files. Saved reports remain in the local workspace.

**Continue in code.** Install the Python or TypeScript SDK from the matching checkout. Copy a read-only example into a clean directory to retrieve the same bytes. For a fresh review use the second example in its own directory. Keep the original filenames under `inputs/` if you used custom code. The example checks their hashes before upload. Run `python review.py --start` or `npx tsx review.ts --start` in an ESM project. Each fresh start can cost money. Use `--resume` with the original journal and `--close` to release the VM. Move a downloaded output before reading it again. A journal missing its run ID requires reconciliation in Sessions.

## Managed Linux builds

The Linux builder produces a sibling `install.sh` pinned to the archive digest. Verify the installer and archive against a trusted release before running either. With both files in one private directory run `bash install.sh && "$HOME/.local/bin/hexagon"`. A build with `HEXAGON_RELEASE_TAG` set to its published version can fetch the matching archive if absent. Installation does not change your shell profile or add a system daemon.

Stop the managed service with `~/.local/bin/hexagon stop` before maintenance. Use `hexagon upgrade PATH SHA256` with a trusted archive and its expected digest. Activation follows a successful `doctor`. Use `hexagon rollback` to switch to the previous binary. Back up the workspace first and check database compatibility. A binary switch cannot undo schema changes. `hexagon uninstall` removes managed binaries and keeps `~/.hexagon/boxlite`. Use an extracted bundle for a custom data directory.

## Install on Linux

The [English guide](https://docs.hexagon.autos/en/start/boxlite) and [中文指南](https://docs.hexagon.autos/zh-CN/start/boxlite) include a copyable installation command pinned to the v0.1.0 installer digest.

Use an ordinary user account on Ubuntu 22.04 x86_64 with access to `/dev/kvm`, working unprivileged user namespaces, Bubblewrap, Bash, curl, GNU tar, xz, coreutils, flock and 4 GiB of free space. Test with `bwrap --unshare-user --ro-bind / / -- /usr/bin/true`. If this fails, consult your administrator. Keep the system security policy in place.

Download `install.sh` and `install.sh.sha256` from the [Linux v0.1.0 release](https://github.com/NexusFox88/Hexagon/releases/tag/v0.1.0) into an empty private directory. With GitHub CLI you can also verify provenance using `gh attestation verify install.sh --repo NexusFox88/Hexagon`. Compare the checksum with a trusted copy before running the script. The installer verifies the versioned archive.

```sh
sha256sum -c install.sh.sha256 &&
bash install.sh &&
"$HOME/.local/bin/hexagon"
```

For an unmanaged installation, verify the archive and extract it into a private directory. Run `./hexagon` there. The older `./hexagon quickstart --sandbox boxlite` CLI task remains available for testing a dedicated HTTPS Messages endpoint and exporting `hello.txt`.

The installer downloads Node.js, PostgreSQL, npm packages and the guest image layers on first use. Keep the directory writable and private. If a download stops, run the same command from the same directory. Model weights are separate. You can run a local HTTPS server reachable as `host.boxlite.internal`. For a self-signed test server, `HEXAGON_BOXLITE_HOST_CERT` accepts a public PEM leaf with that single DNS name. Keep the private key on the host.

## Start on Apple Silicon

Use the extracted **BoxLite** bundle. The compressed macOS build is about 250 MiB. Leave several GiB free for extraction, image caches, the VM and PostgreSQL. Hardware virtualization must be available. The bundle includes Node, PostgreSQL and the guest image. It does not install a system daemon or require Docker. This repository does not yet distribute a signed, notarized download. Verify the archive against the digest from your trusted build before extracting. A local checksum alone does not establish who built it.

```sh
./hexagon quickstart --sandbox boxlite
```

1. Press Enter to select `MiniMax-M3` at `https://api.minimaxi.com/anthropic` if you use that service. Type `custom` for another HTTPS Messages endpoint with tool calling. Other combinations need independent verification. You can also select a verified model from this workspace.
2. Read the endpoint, task and key notice. Validation and inference may cost money. Only confirm if you trust the code in this VM. Paste a dedicated key at the hidden prompt when asked. Declining stops before model verification or task creation.
3. Open the printed `hello.txt`. It should contain `Hello from Hexagon` and one newline. The CLI checks the actual downloaded bytes, size and SHA-256, closes the Session, verifies removal and downloads the file again. The Console link opens the original Session. Use API Playground to generate Python or TypeScript code for another task.

The agent runs inside the VM. It has outbound internet access and can read the model key in `sandbox` credential mode. The host checkout is not mounted. The control plane stores the model connection encrypted in the private workspace. Do not give this preview an unrestricted production key. Native key isolation, arbitrary images, network allowlists and attached host directories are unavailable. The Console supports a tool-capable model on loopback. CLI quickstart uses a Messages endpoint. For both paths, prompts and tool results go to the selected model.

## Stop, resume or retry

| Situation | Action |
| --- | --- |
| Terminal closed or the observer timed out | `./hexagon quickstart --resume` uses the saved Session and submission key. It never starts a new turn for a known Run. |
| Session creation response was lost | Inspect Sessions before retrying. The launcher stops if it cannot prove which Session was created. |
| The model was rejected | Check the endpoint, model ID, quota and dedicated key in Console. Correct the connection before retrying. |
| VM cleanup is pending | Resume observation. Keep the workspace and inspect resource operations until removal is confirmed. |
| The previous task is closed | `./hexagon quickstart --new` starts another potentially billable task. The prior journal and exported file are retained. |
| Missing image, low disk space or unsupported hardware | Run `./hexagon doctor --sandbox boxlite`. Restore the trusted bundle or fix the reported prerequisite. The launcher will not switch to a cloud provider. |
| Manage local services | `./hexagon status`, `./hexagon stop` and `./hexagon start` manage the private database and control plane. Close active Sessions before stopping if you want to release their VMs. |

The default data directory is `~/.hexagon/boxlite`. Set `HEXAGON_DATA_DIR` to a new, private location to isolate a test. The launcher ignores ambient `DATABASE_URL`. PostgreSQL accepts authenticated connections on a private Unix socket only. If another workspace owns the default SDK descriptor, set `HEXAGON_DATA_DIR` in your SDK shell. The local Console and SDKs use the same owner identity. Keep `owner.json`, `master.key`, `postgres.json`, database, journals and logs private. Removing the extracted application after stopping it leaves your data in place. Back up the complete stopped workspace before changing builds. Restore at the same path and retain the matching bundle.

For automation, inject `HEXAGON_MODEL_URL`, `HEXAGON_MODEL_ID` and `HEXAGON_MODEL_KEY` through a process supervisor or use `HEXAGON_MODEL_CONNECTION_ID`. Pass `--allow-guest-model-key` only after reviewing the requested access. Never put the key in command arguments or a committed file.

## Build and verify from source

Build on the target platform with Node 24, npm and tar. The builder downloads the pinned base image and locked guest packages. The packaged launcher uses those local assets. Use a new destination for each build.

```sh
npm ci
npm run build:boxlite-image
npm run build:boxlite -- .local/releases/hexagon-darwin-arm64
cd .local/releases
shasum -a 256 -c hexagon-darwin-arm64.tar.gz.sha256
cd hexagon-darwin-arm64
./hexagon doctor --sandbox boxlite
./hexagon quickstart --sandbox boxlite
```

For source development, build the SDK with `npm --prefix sdk/typescript run build`. Use the repository launcher with `HEXAGON_PG_BIN` pointing to PostgreSQL 17 binaries if `pg_ctl` is outside PATH. The normal [operator path](local-installation.md) continues to support an external PostgreSQL database and cloud providers.

From the source root, `npm run verify:boxlite:native` runs a real local VM with no model. After quickstart succeeds in a disposable workspace, set `HEXAGON_DATA_DIR` and run `npm run verify:boxlite -- --allow-two-model-runs` to submit two more billable tasks. Python 3.10+ is required for the Python SDK test. The test reconnects each stream, compares event IDs, checks conflicting submissions and downloads retained files. For a fresh bundle trial, provide the three model variables above and run `npm run verify:boxlite:first-run -- .local/releases/hexagon-darwin-arm64.tar.gz --allow-guest-model-key`. This uses a rate-limited loopback server and a fresh home directory. `HEXAGON_TEST_MBIT` defaults to 100. Private trial data stays under `.local`. This measures an automated first run on the current host.

## 中文速览

Linux x86_64 用户可从[发行页](https://github.com/NexusFox88/Hexagon/releases/tag/v0.1.0)下载 `install.sh` 和 `install.sh.sha256`，在空目录中按[安装说明](#install-on-linux)核验并运行。Linux 需要 KVM、Bubblewrap、用户命名空间和至少 4 GiB 空间。Apple Silicon Mac 可从源码构建，尚未提供签名公证的安装包。

执行 `~/.local/bin/hexagon`，在「会话」使用运费示例或添加自己的源码，选择本机支持工具调用的模型或专用 HTTPS 端点。先检查文件和模型的数据边界。可选的测试设计会启动第二台虚拟机。刷新后可回到原任务，下载报告后分别关闭会话。结果页可复制只读示例或带 `--start`、`--resume`、`--close` 的双 SDK 示例。`~/.local/bin/hexagon stop` 只停止管理服务，数据保留。升级和回退前请备份工作区。
