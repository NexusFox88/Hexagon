import { randomBytes, randomUUID } from "node:crypto";
import {
  rmdir,
  lstat,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile,
  link,
} from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import schema from "./events.json" with { type: "json" };

const endpoint = "https://hexagon-telemetry.gobare-website.workers.dev/v1";
const placeholder = "0".repeat(32);
const newId = () => randomBytes(16).toString("hex");
const validId = /^[a-f0-9]{32}$/;
const versionFormat = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const disabled = /^(0|off|false|no)$/i;
export function blocked(env: NodeJS.ProcessEnv = process.env) {
  return (
    disabled.test(env.HEXAGON_TELEMETRY?.trim() ?? "") ||
    env.NODE_ENV === "test" ||
    [
      "CI",
      "GITHUB_ACTIONS",
      "GITLAB_CI",
      "BUILDKITE",
      "TF_BUILD",
      "JENKINS_URL",
      "VITEST",
      "DNT",
      "DO_NOT_TRACK",
      "SEC_GPC",
    ].some((k) => Boolean(env[k]) && !disabled.test(env[k]!.trim()))
  );
}

function sample(
  id: string,
  surface: string,
  operation: string,
  result: string,
  version: string,
) {
  if (
    !(surface === "service"
      ? schema.service.includes(operation)
      : schema.surfaces.includes(surface) && schema.client.includes(operation))
  )
    return;
  if (
    !["ok", "error"].includes(result) &&
    !(operation === "run_observed" && result === "cancelled")
  )
    return;
  return {
    id,
    surface,
    operation,
    result,
    version: versionFormat.test(version) ? version : "dev",
    os:
      process.platform === "win32"
        ? "windows"
        : ["darwin", "linux"].includes(process.platform)
          ? process.platform
          : "other",
    arch:
      process.arch === "x64"
        ? "amd64"
        : process.arch === "arm64"
          ? "arm64"
          : "other",
  };
}

export class LocalUsage {
  private path: string;
  private busy = 0;
  constructor(
    private dir = join(homedir(), ".hexagon", "telemetry"),
    private env: NodeJS.ProcessEnv = process.env,
    private send: typeof fetch = fetch,
  ) {
    this.path = join(dir, "usage-v1");
  }
  private async checkDir() {
    const stat = await lstat(this.dir);
    if (
      !stat.isDirectory() ||
      (process.platform !== "win32" &&
        (stat.uid !== process.getuid?.() || stat.mode & 0o077))
    )
      throw Error("unsafe_directory");
  }
  private async state() {
    try {
      await this.checkDir();
      const stat = await lstat(this.path);
      if (
        !stat.isFile() ||
        stat.size > 32 ||
        (process.platform !== "win32" &&
          (stat.uid !== process.getuid?.() || stat.mode & 0o077))
      )
        return "invalid";
      const value = await readFile(this.path, "utf8");
      return value === "off" || validId.test(value) ? value : "invalid";
    } catch {
      return "invalid";
    }
  }
  private async save(value: string, fresh = false) {
    await this.checkDir();
    const temp = join(this.dir, randomUUID());
    await writeFile(temp, value, { flag: "wx", mode: 0o600 });
    try {
      if (fresh) await link(temp, this.path);
      else await rename(temp, this.path);
    } finally {
      await unlink(temp).catch(() => {});
    }
  }
  // Only a newly created preference directory qualifies for default-on.
  async prepare(notice: (message: string) => void = console.error) {
    if (blocked(this.env)) return false;
    try {
      const created = await mkdir(this.dir, { recursive: true, mode: 0o700 });
      if (created) {
        notice(
          "Hexagon local usage telemetry is on. Sends a random installation ID, action, result, client, version and platform via Cloudflare to PostHog US. No task content. This startup is skipped. Disable with ./hexagon telemetry disable (npm run local -- telemetry disable) or set HEXAGON_TELEMETRY=0 before startup.",
        );
        await this.save(newId(), true);
        return false;
      }
      return validId.test(await this.state());
    } catch {
      return false;
    }
  }
  private loadedVersion?: Promise<string>;
  private version() {
    return (this.loadedVersion ??= this.readVersion());
  }
  private async readVersion() {
    try {
      return String(
        JSON.parse(
          await readFile(
            new URL("../../release.json", import.meta.url),
            "utf8",
          ),
        ).version ?? "dev",
      );
    } catch {
      return "dev";
    }
  }
  async command(action = "status") {
    if (action === "preview")
      return {
        endpoint,
        example: sample(
          placeholder,
          "api",
          "session_create",
          "ok",
          await this.version(),
        ),
        schema,
      };
    if (!["status", "enable", "disable", "reset"].includes(action))
      throw Error("invalid_telemetry_command");
    if (action !== "status") {
      await mkdir(this.dir, { recursive: true, mode: 0o700 });
      await this.checkDir();
      // Serialize preference changes. Default creation never overwrites a preference.
      const lock = join(this.dir, "change.lock");
      await mkdir(lock);
      try {
        if (action !== "reset" || validId.test(await this.state()))
          await this.save(action === "disable" ? "off" : newId());
      } finally {
        await rmdir(lock);
      }
    }
    let state = await this.state();
    if (state === "invalid") {
      try {
        await lstat(this.dir);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") state = "new";
      }
    }
    const preference =
      state === "new" ? "default-on" : validId.test(state) ? "on" : state;
    return {
      preference,
      enabled:
        !blocked(this.env) &&
        (preference === "on" || preference === "default-on"),
      environmentBlocked: blocked(this.env),
      file: this.path,
      endpoint,
    };
  }
  record(surface: string, operation: string, result: string) {
    if (this.busy >= 4 || blocked(this.env)) return;
    this.busy++;
    void this.deliver(surface, operation, result)
      .catch(() => {})
      .finally(() => {
        this.busy--;
      });
  }
  private async deliver(surface: string, operation: string, result: string) {
    const id = await this.state();
    if (!validId.test(id)) return;
    const event = sample(id, surface, operation, result, await this.version());
    if (!event) return;
    const uuid = randomUUID();
    for (let i = 0; i < 2; i++) {
      if (i) await delay(250, undefined, { ref: false });
      if (blocked(this.env) || (await this.state()) !== id) return;
      try {
        const response = await this.send(endpoint, {
          method: "POST",
          redirect: "manual",
          credentials: "omit",
          headers: {
            "Content-Type": "application/json",
            "X-Hexagon-Event": uuid,
          },
          body: JSON.stringify(event),
          signal: AbortSignal.timeout(5500),
        });
        await response.body?.cancel().catch(() => {});
        if (response.status < 500) return;
      } catch {
        /* Drop after one bounded retry. */
      }
    }
  }
}

// All entry points use the same preference directory, including packaged launchers.
export async function usageCommand(args: string[]) {
  try {
    if (args.length > 1) throw Error();
    console.log(
      JSON.stringify(await new LocalUsage().command(args[0]), null, 2),
    );
  } catch {
    console.error(
      "Cannot manage telemetry. Check file permissions and use status, preview, enable, disable or reset.",
    );
    process.exitCode = 1;
  }
}
