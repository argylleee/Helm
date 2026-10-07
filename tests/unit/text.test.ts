import { expect, it } from "vitest";
import { commandText } from "../../src/cli/text.js";
it("shows platform setup and short labels instead of a raw diagnostics dump", () => {
  const text = commandText("doctor", {
    dataDir: "private-runtime-path",
    providers: [
      {
        provider: "codex",
        status: "degraded",
        details: "Signed in · 8 platform models · benchmark execution unavailable",
      },
    ],
  });
  expect(text).toContain("Codex uses its existing sign-in");
  expect(text).not.toContain("private-runtime-path");
  expect(text).not.toContain("Start an existing Ollama");
});
it("names catalog models without claiming they can run", () => {
  expect(
    commandText("models", [
      {
        provider: "codex",
        modelId: "gpt-6.1-sol",
        displayName: "GPT-6.1-Sol",
        availability: "catalog_only",
      },
    ]),
  ).toContain("Catalog available; execution pending");
});
