import { Command, CommanderError, Option } from "commander";
import { writeFile, mkdir, lstat } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, saveConfig } from "../config/config.js";
import { createService, type HelmService } from "../app/service.js";
import type { CliResponse, Report, RunOptions } from "../domain/contracts.js";
import { HelmError, safeError, exitCode } from "../domain/errors.js";
import { configSchema, runOptionsSchema } from "../domain/schemas.js";
import { publicReport, markdownReport, htmlReport } from "../reports/render.js";
import { integrationAction, listIntegrations, type Host } from "../integrations/installer.js";
import { sanitize } from "../domain/util.js";
import { commandText } from "./text.js";

type Options = Record<string, any>;
export async function main(argv = process.argv): Promise<void> {
  let service: HelmService | undefined;
  let commandName = "helm-eval";
  let outputWritten = false;
  const wantsJson = argv.includes("--json");
  const program = new Command()
    .name("helm-eval")
    .description("Helm — evidence-based accessible model benchmarking")
    .version("0.1.0")
    .exitOverride();
  program.configureOutput({
    writeOut: (text) => {
      if (!wantsJson) process.stdout.write(text);
    },
    writeErr: (text) => {
      if (!wantsJson) process.stderr.write(text);
    },
  });
  program
    .option("--json", "one versioned JSON response on stdout")
    .option("--offline", "loopback providers only; no registry/remote calls")
    .option("--local-only", "alias of --offline")
    .option("--no-update", "disable startup data update")
    .option("--data-dir <path>", "isolated settings/history location")
    .addOption(new Option("--fixture", "development-only synthetic test transport").hideHelp())
    .addOption(
      new Option(
        "--platform <platform>",
        "platform access (default: codex); direct enables separate local/API providers",
      )
        .choices(["codex", "direct"])
        .default("codex"),
    )
    .option("--allow-remote", "explicit authorization for remote provider calls")
    .option("--plain", "plain terminal UI without colors or borders");
  const opts = (cmd?: Command): Options => ({
    ...program.opts(),
    ...(cmd?.optsWithGlobals() ?? {}),
  });
  async function getService(cmd?: Command) {
    if (!service) {
      const input = opts(cmd);
      const config = await loadConfig({
        ...(input.dataDir ? { dataDir: input.dataDir } : {}),
        ...(input.offline || input.localOnly ? { offline: true } : {}),
        ...(input.update === false ? { autoUpdate: false } : {}),
      });
      service = await createService(config, {
        fixture: input.fixture,
        allowRemote: input.allowRemote,
        platform: input.platform,
      });
    }
    return service;
  }
  function respond(
    data: unknown,
    warnings: string[] = [],
    status: "ok" | "partial" = "ok",
    error: CliResponse["error"] = null,
  ) {
    const response: CliResponse = {
      schemaVersion: "1.0",
      command: commandName,
      status,
      data,
      warnings: warnings.map((message) => ({ code: "Notice", message })),
      error,
    };
    if (wantsJson || program.opts().json) process.stdout.write(`${JSON.stringify(response)}\n`);
    else if (typeof data === "string") process.stdout.write(sanitize(data));
    else process.stdout.write(`${sanitize(commandText(commandName, data))}\n`);
    outputWritten = true;
  }
  const action =
    (name: string, handler: (...args: any[]) => Promise<void>) =>
    async (...args: any[]) => {
      commandName = name;
      await handler(...args);
    };
  program.command("doctor").action(
    action("doctor", async (_opts, cmd) => {
      respond(await (await getService(cmd)).doctor());
    }),
  );
  program.command("models").action(
    action("models", async (_opts, cmd) => {
      const data = await (await getService(cmd)).models();
      respond(data.models, data.warnings);
    }),
  );
  program
    .command("probe <model>")
    .description("Explicit, metered callability probe")
    .action(
      action("probe", async (model, _opts, cmd) => {
        respond(await (await getService(cmd)).probe(model, AbortSignal.timeout(60000)));
      }),
    );
  const list = async (_opts: unknown, cmd: Command) => {
    respond(await (await getService(cmd)).registry.list());
  };
  program.command("benchmarks").action(action("benchmarks", list));
  const benchmark = program.command("benchmark");
  benchmark.command("list").action(action("benchmark list", list));
  function runFlags(cmd: Command) {
    return cmd
      .option(
        "--model <provider/id>",
        "explicit model; repeat for multiple",
        (value: string, previous: string[]) => [...previous, value],
        [],
      )
      .option(
        "--generation <id>",
        "pin generation; repeat for multiple",
        (value: string, previous: string[]) => [...previous, value],
        [],
      )
      .option("--profile <name>", "quick or standard", "quick")
      .option("--mode <name>", "mixed, stable or fresh", "mixed")
      .option("--task-cap <count>", "tasks per selected suite")
      .option("--repeats <count>", "trials per task")
      .option("--timeout <ms>", "per-call timeout")
      .option("--deadline <ms>", "whole-run deadline", "1800000")
      .option("--concurrency <count>", "parallel requests", "1")
      .option("--max-requests <count>", "total request budget including probes")
      .option("--max-output-tokens <count>", "requested output bound", "1024")
      .option(
        "--effort <level>",
        "Codex reasoning effort: low, medium, high, xhigh, max, ultra",
        "low",
      )
      .option("--seed <number>", "recorded selection/order seed", "42")
      .option("--yes", "run without interactive confirmation")
      .option("--no-confirm", "alias of --yes; requires explicit limits")
      .option("--format <format>", "json, markdown or html")
      .option("--output <file>", "write report to file");
  }
  function options(input: Options): RunOptions {
    if (
      (input.yes || input.confirm === false || !process.stdin.isTTY) &&
      (!input.model?.length ||
        !input.taskCap ||
        !input.repeats ||
        !input.timeout ||
        !input.maxRequests)
    )
      throw new HelmError(
        "InvalidInput",
        "Automation requires explicit --model, --task-cap, --repeats, --timeout and --max-requests.",
      );
    return runOptionsSchema.parse({
      profile: input.profile,
      mode: input.mode,
      taskCap: Number(input.taskCap ?? (input.profile === "standard" ? 24 : 12)),
      repeats: Number(input.repeats ?? (input.profile === "standard" ? 2 : 1)),
      concurrency: Number(input.concurrency),
      timeoutMs: Number(input.timeout ?? 60000),
      deadlineMs: Number(input.deadline),
      maxRequests: Number(input.maxRequests ?? 4096),
      maxOutputTokens: Number(input.maxOutputTokens),
      reasoningEffort: input.effort,
      seed: Number(input.seed),
      allowRemote: Boolean(input.allowRemote),
    });
  }
  async function outputReport(report: Report, input: Options) {
    const visible = publicReport(report);
    const format = input.format ?? "json";
    if (!["json", "markdown", "html"].includes(format))
      throw new HelmError("InvalidInput", "Format must be json, markdown or html.");
    const content =
      format === "markdown"
        ? markdownReport(visible)
        : format === "html"
          ? htmlReport(visible)
          : `${JSON.stringify(visible, null, 2)}\n`;
    if (input.output) {
      await mkdir(dirname(input.output), { recursive: true });
      await writeFile(input.output, content, { flag: "wx", mode: 0o600 });
      respond({ output: input.output, runId: report.run.id });
    } else if (format !== "json" && !wantsJson) respond(content);
    else
      respond(visible, report.run.warnings, report.run.status === "completed" ? "ok" : "partial");
  }
  async function run(suites: string[], cmd: Command) {
    const input = opts(cmd);
    if (input.format && !["json", "markdown", "html"].includes(input.format))
      throw new HelmError("InvalidInput", "Format must be json, markdown or html.");
    if (input.output) {
      try {
        await lstat(input.output);
        throw new HelmError("InvalidInput", "Output file already exists. Choose a new path.");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    const app = await getService(cmd);
    const plan = await app.plan(
      suites,
      input.model,
      options(input),
      input.generation.length ? input.generation : undefined,
    );
    if (!(input.yes || input.confirm === false)) {
      if (wantsJson)
        throw new HelmError("InvalidInput", "JSON runs require --yes with explicit limits.");
      const { createInterface } = await import("node:readline/promises");
      const prompt = createInterface({ input: process.stdin, output: process.stderr });
      const reply = await prompt.question(
        `Run ${plan.requestCount} bounded requests on ${plan.models.length} models (${plan.generations.map((generation) => generation.id).join(", ")})? [y/N] `,
      );
      prompt.close();
      if (reply.toLowerCase() !== "y") throw new HelmError("Cancelled", "Run not confirmed.");
    }
    const abort = new AbortController();
    const cancel = () => abort.abort();
    process.on("SIGINT", cancel);
    process.on("SIGTERM", cancel);
    try {
      const report = await app.run(plan, abort.signal, (event) => {
        if (event.type === "task.finished" && !wantsJson)
          process.stderr.write(`${event.completed}/${event.total}\r`);
      });
      await outputReport(report, input);
      process.exitCode =
        report.run.status === "cancelled" ? 130 : report.run.status === "completed" ? 0 : 1;
    } finally {
      process.off("SIGINT", cancel);
      process.off("SIGTERM", cancel);
    }
  }
  runFlags(benchmark.command("run <suites...>")).action(
    action("benchmark run", async (suites, _opts, cmd) =>
      run(
        suites.flatMap((suite: string) => suite.split(",")),
        cmd,
      ),
    ),
  );
  runFlags(
    program.command("ask <task>").option("--run", "execute selected suite after review"),
  ).action(
    action("ask", async (task, _opts, cmd) => {
      const app = await getService(cmd);
      const proposal = app.propose(task);
      if (!proposal.supported) {
        respond(proposal, proposal.assumptions, "partial", {
          code: "InsufficientEvidence",
          message: "No validated suite matches the workflow.",
          retryable: false,
        });
        process.exitCode = 4;
      } else if (opts(cmd).run) await run(proposal.suites, cmd);
      else respond(proposal);
    }),
  );
  program.command("history").action(
    action("history", async (_opts, cmd) => {
      respond(
        (await (await getService(cmd)).history()).map((run) => ({
          id: run.id,
          status: run.status,
          createdAt: run.createdAt,
          generations: run.generations.map((generation) => generation.id),
          models: run.models.map((model) => `${model.provider}/${model.modelId}`),
        })),
      );
    }),
  );
  program
    .command("results [id]")
    .option("--format <format>", "json, markdown or html")
    .option("--output <file>", "new report output file")
    .action(
      action("results", async (id, _opts, cmd) => {
        await outputReport(await (await getService(cmd)).results(id ?? "latest"), opts(cmd));
      }),
    );
  program
    .command("compare")
    .requiredOption("--runs <ids>", "comma-separated run IDs")
    .action(
      action("compare", async (_opts, cmd) => {
        respond(await (await getService(cmd)).compare(String(opts(cmd).runs).split(",")));
      }),
    );
  program
    .command("update")
    .option("--check", "check verified release")
    .option("--apply", "install verified release")
    .option("--rollback <generation>", "explicit generation rollback")
    .action(
      action("update", async (_opts, cmd) => {
        const app = await getService(cmd);
        const input = opts(cmd);
        if ([input.check, input.apply, Boolean(input.rollback)].filter(Boolean).length !== 1)
          throw new HelmError(
            "InvalidInput",
            "Choose exactly one of --check, --apply or --rollback.",
          );
        if (input.rollback) {
          await app.registry.rollback(input.rollback);
          respond({ active: input.rollback });
        } else respond(await app.update(input.apply ? "apply" : "check"));
      }),
    );
  const config = program.command("config");
  config.command("show").action(
    action("config show", async (_opts, cmd) => {
      respond((await getService(cmd)).config);
    }),
  );
  config.command("set <key> <value>").action(
    action("config set", async (key, value, _opts, cmd) => {
      const app = await getService(cmd);
      if (["schemaVersion", "dataDir"].includes(key))
        throw new HelmError("InvalidInput", "This setting cannot be changed through config set.");
      let parsed = value;
      try {
        parsed = JSON.parse(value);
      } catch {
        /* String setting. */
      }
      const updated = configSchema.parse({ ...app.config, [key]: parsed });
      await loadConfig(updated);
      await saveConfig(updated);
      respond(updated);
    }),
  );
  const integrations = program.command("integrations");
  integrations
    .command("list")
    .action(action("integrations list", async () => respond(listIntegrations())));
  for (const verb of ["install", "uninstall"] as const)
    integrations
      .command(verb)
      .requiredOption("--host <host>", "claude, opencode or codex")
      .option("--scope <scope>", "project only", "project")
      .option("--project <path>", "target project", process.cwd())
      .option("--dry-run", "diff preview without writing")
      .option("--replace", "backup and replace a collision")
      .option("--yes", "authorize previewed change")
      .action(
        action(`integrations ${verb}`, async (_opts, cmd) => {
          const input = opts(cmd);
          if (input.scope !== "project")
            throw new HelmError(
              "InvalidInput",
              "Only explicit project-scoped installation is supported in V1.",
            );
          respond(
            await integrationAction(
              input.host as Host,
              verb,
              input.project,
              fileURLToPath(new URL("../../integrations/templates/", import.meta.url)),
              input,
            ),
          );
        }),
      );
  program.action(async () => {
    const input = opts();
    if (wantsJson || !process.stdin.isTTY || !process.stdout.isTTY)
      throw new HelmError(
        "InvalidInput",
        "Choose a headless command: doctor, models, ask, benchmarks, benchmark run, results, history, compare, update, config or integrations.",
      );
    const app = await getService();
    const { launchTui } = await import("../tui/index.js");
    void app.autoUpdate().then((result) => {
      if (result.checked || /^[A-Z][a-z]+(?:Error|Failed|Input)$/.test(result.message))
        process.stderr.write(`Registry: ${sanitize(result.message)}\n`);
    });
    await launchTui(app, { plain: Boolean(input.plain) });
  });
  process.stdout.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code === "EPIPE") process.exitCode = 0;
    else process.exitCode = 1;
  });
  try {
    await program.parseAsync(argv);
  } catch (error) {
    if (
      error instanceof CommanderError &&
      ["commander.helpDisplayed", "commander.version"].includes(error.code)
    ) {
      if (wantsJson && !outputWritten)
        respond({ version: "0.1.0", usage: program.helpInformation() });
    } else {
      const data =
        error instanceof CommanderError
          ? {
              code: "InvalidInput" as const,
              message: "Invalid command or arguments. Use --help.",
              retryable: false,
            }
          : safeError(error);
      process.exitCode = exitCode(data);
      if (!outputWritten) {
        if (wantsJson) {
          process.stdout.write(
            `${JSON.stringify({ schemaVersion: "1.0", command: commandName, status: "error", data: null, warnings: [], error: data })}\n`,
          );
        } else process.stderr.write(`${data.code}: ${data.message}\n`);
      }
    }
  } finally {
    await service?.close();
  }
}
