# Run your first agent on this computer

**Developer preview · x86_64 Linux and Apple Silicon macOS**. Run Pi in a Linux VM on this computer. The first task produces a file you can download even after the VM is gone. You need a tool-capable HTTPS Messages endpoint and a dedicated key for that endpoint. No cloud sandbox account is required.

## Install on Linux

Use an ordinary user account on Ubuntu 22.04 x86_64 with access to `/dev/kvm`, working unprivileged user namespaces, Bubblewrap, Bash, curl, GNU tar, xz, coreutils, flock and 4 GiB of free space. Test with `bwrap --unshare-user --ro-bind / / -- /usr/bin/true`. If this fails, consult your administrator. Keep the system security policy in place.

Download the archive and its checksum from the [Linux release](https://github.com/NexusFox88/Hexagon/releases/tag/v0.1.0-boxlite.1) into a new directory. If you use the GitHub CLI, you can also verify the build with `gh attestation verify hexagon-boxlite-linux-x64.tar.gz --repo NexusFox88/Hexagon`.

```sh
sha256sum -c hexagon-boxlite-linux-x64.tar.gz.sha256 &&
mkdir -m 700 hexagon-local &&
tar xzf hexagon-boxlite-linux-x64.tar.gz -C hexagon-local &&
cd hexagon-local &&
./hexagon quickstart --sandbox boxlite
```

The installer downloads Node.js, PostgreSQL, npm packages and the guest image layers on first use. Keep the directory writable and private. If a download stops, run the same command from the same directory. Model weights are separate. You can run a local HTTPS server reachable as `host.boxlite.internal`. For a self-signed test server, `HEXAGON_BOXLITE_HOST_CERT` accepts a public PEM leaf with that single DNS name. Keep the private key on the host.

## Start on Apple Silicon

Use the extracted **BoxLite** bundle. The compressed macOS build is about 250 MiB. Leave several GiB free for extraction, image caches, the VM and PostgreSQL. Hardware virtualization must be available. The bundle includes Node, PostgreSQL and the guest image. It does not install a system daemon or require Docker. This repository does not yet distribute a signed, notarized download. Verify the archive against the digest from your trusted build before extracting. A local checksum alone does not establish who built it.

```sh
./hexagon quickstart --sandbox boxlite
```

1. Press Enter to select `MiniMax-M3` at `https://api.minimaxi.com/anthropic` if you use that service. Type `custom` for another HTTPS Messages endpoint with tool calling. Other combinations need independent verification. You can also select a verified model from this workspace.
2. Read the endpoint, task and key notice. Validation and inference may cost money. Only confirm if you trust the code in this VM. Paste a dedicated key at the hidden prompt when asked. Declining stops before model verification or task creation.
3. Open the printed `hello.txt`. It should contain `Hello from Hexagon` and one newline. The CLI checks the actual downloaded bytes, size and SHA-256, closes the Session, verifies removal and downloads the file again. The Console link opens the original Session. Use API Playground to generate Python or TypeScript code for another task.

The agent runs inside the VM. It has outbound internet access and can read the model key in `sandbox` credential mode. The host checkout is not mounted. The control plane stores the model connection encrypted in the private workspace. Do not give this preview an unrestricted production key. Native key isolation, arbitrary images, network allowlists and attached host directories are unavailable. The tested model is remote. Running the VM locally still sends prompts and tool results to the model.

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

Linux x86_64 用户可从[发行页](https://github.com/NexusFox88/Hexagon/releases/tag/v0.1.0-boxlite.1)下载在线安装包，按上方命令校验、解压。Linux 需要 KVM、Bubblewrap、用户命名空间和至少 4 GiB 空间。Apple Silicon Mac 用户需从源码构建。进入可信的 BoxLite 解压目录，运行 `./hexagon quickstart --sandbox boxlite`。无需注册云沙箱，无需预装 Node、Python、PostgreSQL 或 Docker。终端会显示模型地址、模型名、任务和密钥权限。确认后在隐藏输入框粘贴专用限额密钥。当前实测组合为 Pi 1.5.2 和 MiniMax-M3。模型验证及推理可能计费，提示词和工具结果会发往所选端点。虚拟机里的代码能读取模型密钥，宿主机项目目录不挂载。

看到 `hello.txt` 后，等待虚拟机清理和关闭后重读完成。终端中断可运行 `./hexagon quickstart --resume`，查看历史或下载文件用输出的 Console 链接。`./hexagon stop` 停止管理服务并保留数据。暂停管理期间，正在执行的虚拟机可能继续运行，资源到期回收可能延迟。macOS 包仅供本地开发验证，尚未进行公开发行签名、公证、跨机器和新用户验收。
