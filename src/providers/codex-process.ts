import { spawn } from "node:child_process";
import { StringDecoder } from "node:string_decoder";
import { HelmError } from "../domain/errors.js";

export type NativeCommand = (
  binary: string,
  args: string[],
  options: { signal: AbortSignal; input?: string; cwd?: string; limit?: number },
) => Promise<string>;
/** Owns a dedicated native child; diagnostics never contain stderr or credentials. */
export const nativeCommand: NativeCommand = (binary, args, options) =>
  new Promise((resolve, reject) => {
    if (options.signal.aborted) {
      reject(new HelmError("Cancelled", "Codex request cancelled."));
      return;
    }
    const child = spawn(binary, args, {
      cwd: options.cwd,
      shell: false,
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: ["pipe", "pipe", "pipe"],
    });
    const decoder = new StringDecoder("utf8");
    let output = "";
    let diagnostic = "";
    let size = 0;
    let error: HelmError | undefined;
    let forceTimer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    const kill = (force: boolean) => {
      if (process.platform === "win32" && force && child.pid) {
        const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
          shell: false,
          windowsHide: true,
          stdio: "ignore",
        });
        killer.on("error", () => child.kill("SIGKILL"));
        killer.unref();
      } else if (process.platform !== "win32" && child.pid) {
        try {
          process.kill(-child.pid, force ? "SIGKILL" : "SIGTERM");
        } catch {
          child.kill(force ? "SIGKILL" : "SIGTERM");
        }
      } else child.kill(force ? "SIGKILL" : "SIGTERM");
    };
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(forceTimer);
      options.signal.removeEventListener("abort", abort);
      child.stdin.destroy();
      child.stdout.destroy();
      child.stderr.destroy();
      if (error) reject(error);
      else if (code !== 0) {
        const context = `${diagnostic}\n${output}`;
        const code = /usage limit|rate.?limit|\b429\b/i.test(context)
          ? "RateLimited"
          : /unauthoriz|not logged in|\b401\b/i.test(context)
            ? "AuthenticationRequired"
            : /unknown field|unknown variant|unrecognized|invalid value/i.test(context)
              ? "UnsupportedCapability"
              : "ProviderUnavailable";
        reject(
          new HelmError(
            code,
            code === "RateLimited"
              ? "Codex platform usage limit reached. Retry after your allowance resets."
              : code === "AuthenticationRequired"
                ? "Codex sign-in needs attention. Sign in through Codex and retry."
                : code === "UnsupportedCapability"
                  ? "Installed Codex rejected the audited harness configuration."
                  : "Codex request failed. Check platform sign-in, model access and usage limits.",
            { provider: "codex", retryable: code === "RateLimited" },
          ),
        );
      } else resolve(output + decoder.end());
    };
    const fail = (reason: HelmError) => {
      if (error || settled) return;
      error = reason;
      // Kill the full owned tree before the parent can exit and orphan descendants.
      kill(true);
      forceTimer = setTimeout(() => {
        kill(true);
        finish(null);
      }, 1500);
    };
    const abort = () =>
      fail(new HelmError("Cancelled", "Codex request cancelled.", { provider: "codex" }));
    options.signal.addEventListener("abort", abort, { once: true });
    child.on("error", () =>
      fail(
        new HelmError("ProviderUnavailable", "Could not start the native Codex executable.", {
          provider: "codex",
        }),
      ),
    );
    child.stdin.on("error", () =>
      fail(new HelmError("ProviderUnavailable", "Codex closed its input.")),
    );
    child.on("close", finish);
    const consume = (chunk: Buffer, keep: boolean) => {
      size += chunk.length;
      if (size > (options.limit ?? 1024 * 1024)) {
        fail(new HelmError("MalformedResponse", "Codex response exceeded the output limit."));
        return;
      }
      if (keep) output += decoder.write(chunk);
      else if (diagnostic.length < 16384)
        diagnostic += chunk.toString("utf8").slice(0, 16384 - diagnostic.length);
    };
    child.stdout.on("data", (chunk) => consume(chunk, true));
    child.stderr.on("data", (chunk) => consume(chunk, false));
    child.stdin.end(options.input ?? "");
  });
