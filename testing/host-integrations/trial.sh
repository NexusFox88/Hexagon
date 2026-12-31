set -euo pipefail
umask 077
root=$(mktemp -d)
export REPO="$PWD"
npm ci --ignore-scripts --no-audit --no-fund
node --import tsx testing/host-integrations/start.mts "$root" > "$root/plane.log" 2>&1 &
pid=$!
trap 'kill "$pid" || true' EXIT
tgz=hexagon-agent-sdk-0.3.0.tgz
curl -fsSL --retry 2 "https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/$tgz" -o "$root/$tgz"
grep "$tgz" sdk/release/0.3.0.sha256 > "$root/sums"
cp testing/host-integrations/{native,mastra}.mjs "$root/"
cd "$root"
sha256sum -c sums
get() {
  mkdir -p "$(dirname "$3")"
  curl -fsSL --retry 2 "https://raw.githubusercontent.com/$1/$2/$3" -o "$3"
}
get BloopAI/vibe-kanban 09576b3e6589abe3ee11d090fc1abd506bc39272 packages/web-core/src/shared/lib/streamJsonPatchEntries.ts
get assistant-ui/assistant-ui 0fa7d04d045cb77f9b7dfb79e53a35a4757d7e06 packages/core/src/react/runtimes/assistant-transport/replayBoundaryStream.ts
get nexu-io/open-design f7894f75dc31e4600f70f4becfbf7a6ce4147381 apps/daemon/src/claude-diagnostics.ts
get CopilotKit/CopilotKit 019f143ba2b9b4e061b84427b85dd512de7318ef packages/core/src/utils/connect-replay.ts
get BloopAI/vibe-kanban 09576b3e6589abe3ee11d090fc1abd506bc39272 packages/web-core/src/shared/lib/jsonPatch.ts
get nexu-io/open-design f7894f75dc31e4600f70f4becfbf7a6ce4147381 apps/daemon/src/redact.ts
get assistant-ui/assistant-ui 0fa7d04d045cb77f9b7dfb79e53a35a4757d7e06 packages/assistant-stream/src/resumable/stores/redis.ts
get assistant-ui/assistant-ui 0fa7d04d045cb77f9b7dfb79e53a35a4757d7e06 packages/assistant-stream/src/resumable/stores/redis-impl.ts
get assistant-ui/assistant-ui 0fa7d04d045cb77f9b7dfb79e53a35a4757d7e06 packages/assistant-stream/src/resumable/stores/redis-script.ts
get assistant-ui/assistant-ui 0fa7d04d045cb77f9b7dfb79e53a35a4757d7e06 packages/assistant-stream/src/resumable/errors.ts
get assistant-ui/assistant-ui 0fa7d04d045cb77f9b7dfb79e53a35a4757d7e06 packages/assistant-stream/src/resumable/constants.ts
get assistant-ui/assistant-ui 0fa7d04d045cb77f9b7dfb79e53a35a4757d7e06 packages/assistant-stream/src/core/utils/generateId.ts
echo '{"type":"module","private":true}' >package.json
export DO_NOT_TRACK=1 OTEL_SDK_DISABLED=true MASTRA_TELEMETRY_DISABLED=true
npm i --no-audit --no-fund --ignore-scripts --legacy-peer-deps "./$tgz" ai@7.1.23 @ag-ui/client@1.0.9 @assistant-ui/store @assistant-ui/tap react@19 rxjs@7 redis@5 nanoid@5 ws@8 esbuild immer rfc6902 @mastra/core@1.91.0 @mastra/libsql@1.35.1 zod@4 tsx
node --import tsx native.mjs
