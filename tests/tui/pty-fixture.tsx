import { launchTui, type TuiService } from "../../src/tui/index.js";
const unsupported = async (): Promise<never> => {
  throw new Error("Unsupported synthetic fixture operation");
};
const service: TuiService = {
  config: {
    schemaVersion: "1.0",
    dataDir: "/synthetic",
    offline: true,
    retainResponses: false,
    reducedMotion: true,
    updateIntervalHours: 24,
    autoUpdate: false,
    ollamaUrl: "http://localhost:11434",
    lmstudioUrl: "http://localhost:1234",
    lmstudioKeyEnv: "LM_KEY",
    openaiKeyEnv: "OPENAI_KEY",
    anthropicKeyEnv: "ANTHROPIC_KEY",
    registryUrl: null,
    registryKeys: {},
  },
  models: async () => ({ models: [], warnings: ["SYNTHETIC FIXTURE"] }),
  propose: () => ({
    suites: [],
    reasons: ["SYNTHETIC FIXTURE"],
    assumptions: [],
    supported: false,
  }),
  plan: unsupported,
  run: unsupported,
  history: async () => [],
  results: unsupported,
  doctor: async () => ({ status: "SYNTHETIC FIXTURE" }),
  update: async () => ({ configured: false }),
  close: async () => {
    process.stdout.write("HELM_FIXTURE_CLOSED\n");
  },
};
await launchTui(service);
