import { z } from "zod";

export const schemaVersion = z.literal("1.0");
export const availabilitySchema = z.enum(["callable", "catalog_only", "unavailable", "unknown"]);
export const capabilitySchema = z.enum(["supported", "unsupported", "unknown"]);
export const modelSchema = z.object({
  provider: z.string().min(1),
  modelId: z.string().min(1),
  displayName: z.string(),
  availability: availabilitySchema,
  capabilities: z.record(z.string(), capabilitySchema),
  isLocal: z.boolean().nullable(),
  contextLength: z.number().int().positive().nullable(),
  observedAt: z.string(),
  snapshot: z.string(),
  adapterVersion: z.string(),
  harness: z.enum(["direct", "codex-harness", "opencode-harness", "fixture"]),
  metadata: z.record(z.string(), z.unknown()),
});
export const metricSchema = z.object({
  value: z.number().finite().nonnegative().nullable(),
  source: z.string(),
  unit: z.string(),
  reasonUnavailable: z.string().optional(),
});
export const errorCodes = [
  "ProviderUnavailable",
  "AuthenticationRequired",
  "ModelCatalogOnly",
  "ModelNotFound",
  "UnsupportedCapability",
  "RateLimited",
  "RequestTimeout",
  "Cancelled",
  "MalformedResponse",
  "BudgetExceeded",
  "NetworkDisabled",
  "ProviderChanged",
  "EvaluationInvalid",
  "StorageError",
  "RegistryVerificationFailed",
  "InvalidInput",
  "InsufficientEvidence",
  "IncompatibleComparison",
] as const;
export const errorSchema = z.object({
  code: z.enum(errorCodes),
  message: z.string(),
  retryable: z.boolean(),
  provider: z.string().optional(),
  runId: z.string().optional(),
  taskId: z.string().optional(),
});
export const evaluatorConfigSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("exact"),
      expected: z.string(),
      normalize: z.boolean().default(true),
    })
    .strict(),
  z
    .object({
      type: z.literal("constraints"),
      includes: z.array(z.string()).max(20),
      excludes: z.array(z.string()).max(20),
      maxWords: z.number().int().positive().max(10000).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("json"),
      expected: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
      allowExtra: z.boolean().default(false),
    })
    .strict(),
]);
export const taskSchema = z
  .object({
    schemaVersion,
    id: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,100}$/),
    version: z.string(),
    category: z.enum(["coding", "reasoning", "instruction", "structured"]),
    role: z.enum(["anchor", "dynamic"]),
    prompt: z.string().min(1).max(32768),
    system: z.string().max(4096).optional(),
    evaluator: evaluatorConfigSchema,
    evaluatorVersion: z.literal("1.0"),
    weight: z.number().positive().max(100).default(1),
    provenance: z.object({ source: z.string(), license: z.string(), reference: z.string() }),
  })
  .strict();
export const generationSchema = z.object({
  schemaVersion,
  id: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,100}$/),
  suite: z.enum(["coding", "reasoning", "instruction", "structured"]),
  version: z.number().int().nonnegative(),
  createdAt: z.string(),
  scoringVersion: z.literal("1.0"),
  tasks: z.array(taskSchema).min(1).max(128),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
});
export const manifestSchema = z
  .object({
    schemaVersion,
    release: z.number().int().nonnegative(),
    keyId: z.string(),
    createdAt: z.string(),
    packs: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,100}$/),
            path: z.string().regex(/^[a-z0-9][a-z0-9._-]*\.json$/),
            sha256: z.string().regex(/^[a-f0-9]{64}$/),
            bytes: z
              .number()
              .int()
              .positive()
              .max(4 * 1024 * 1024),
          })
          .strict(),
      )
      .min(1)
      .max(16),
  })
  .strict();
export const configSchema = z
  .object({
    schemaVersion,
    dataDir: z.string(),
    offline: z.boolean(),
    retainResponses: z.boolean(),
    reducedMotion: z.boolean(),
    updateIntervalHours: z.number().min(1).max(8760),
    autoUpdate: z.boolean(),
    ollamaUrl: z.string().url(),
    lmstudioUrl: z.string().url(),
    lmstudioKeyEnv: z.string(),
    openaiKeyEnv: z.string(),
    anthropicKeyEnv: z.string(),
    registryUrl: z.string().url().nullable(),
    registryKeys: z.record(z.string(), z.string()),
  })
  .strict();
export const runOptionsSchema = z.object({
  reasoningEffort: z.enum(["low", "medium", "high", "xhigh", "max", "ultra"]).optional(),
  profile: z.enum(["quick", "standard"]),
  mode: z.enum(["mixed", "stable", "fresh"]),
  taskCap: z.number().int().min(1).max(128),
  repeats: z.number().int().min(1).max(5),
  concurrency: z.number().int().min(1).max(8),
  timeoutMs: z.number().int().min(1).max(300000),
  deadlineMs: z.number().int().min(1).max(7200000),
  maxRequests: z.number().int().min(1).max(4096),
  maxOutputTokens: z.number().int().min(1).max(32768),
  seed: z.number().int(),
  allowRemote: z.boolean(),
});
export const trialSchema = z.object({
  runId: z.string(),
  provider: z.string(),
  modelId: z.string(),
  taskId: z.string(),
  taskDigest: z.string(),
  generationId: z.string(),
  trialIndex: z.number().int(),
  status: z.enum(["valid", "failed", "cancelled", "skipped"]),
  correctness: z.number().min(0).max(1).nullable(),
  elapsedMs: z.number().nonnegative(),
  inputTokens: metricSchema,
  outputTokens: metricSchema,
  evidence: z.array(z.string()).max(20),
  responseDigest: z.string().nullable(),
  rawResponse: z.string().optional(),
  parameters: z.record(z.string(), z.unknown()),
  error: errorSchema.nullable(),
  startedAt: z.string(),
  finishedAt: z.string(),
});
export const runSchema = z.object({
  schemaVersion,
  id: z.string(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
  status: z.enum(["running", "completed", "partial", "cancelled", "failed", "interrupted"]),
  generations: z.array(generationSchema),
  models: z.array(modelSchema).min(1).max(8),
  options: runOptionsSchema,
  runtime: z.string(),
  environment: z.record(z.string(), z.unknown()),
  trials: z.array(trialSchema),
  warnings: z.array(z.string()),
});
export const recommendationSchema = z.object({
  policyVersion: z.literal("1.0"),
  status: z.enum(["eligible", "insufficient_evidence"]),
  winners: z.array(z.string()),
  commonTasks: z.number().int(),
  reason: z.string(),
  criterion: z.string(),
  excludedTrials: z.number().int(),
});
export const reportSchema = z.object({
  schemaVersion,
  run: runSchema,
  summaries: z.array(
    z.object({
      model: z.string(),
      harness: z.string(),
      valid: z.number().int(),
      scheduled: z.number().int(),
      coverage: z.number(),
      correctness: z.number().nullable(),
      medianLatencyMs: z.number().nullable(),
      p95LatencyMs: z.number().nullable(),
      inputTokens: z.number().nullable(),
      outputTokens: z.number().nullable(),
    }),
  ),
  recommendation: recommendationSchema,
});
export const cliResponseSchema = z.object({
  schemaVersion,
  command: z.string(),
  status: z.enum(["ok", "partial", "error"]),
  data: z.unknown().nullable(),
  warnings: z.array(z.object({ code: z.string(), message: z.string() })),
  error: errorSchema.nullable(),
});
