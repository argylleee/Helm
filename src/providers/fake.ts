import type {
  DiscoveredModel,
  GenerationRequest,
  GenerationResult,
  ModelProvider,
} from "../domain/contracts.js";
import { HelmError } from "../domain/errors.js";
import { unavailableMetric } from "../domain/util.js";
import { discovered } from "./index.js";

/** Test-only transport. Synthetic output is never represented as real model evidence. */
export class FakeProvider implements ModelProvider {
  readonly id = "fixture";
  constructor(
    private readonly respond: (request: GenerationRequest) => string | Promise<string> = () => "OK",
    private readonly modelIds: string[] = ["reference"],
  ) {}
  async health() {
    return { status: "ok" as const };
  }
  async discover(): Promise<DiscoveredModel[]> {
    return this.modelIds.map((id) => ({
      ...discovered(this.id, id, { id, synthetic: true }, true, "fixture"),
      availability: "callable" as const,
      displayName:
        id === "reference"
          ? "Demo reference (expected answers)"
          : id === "baseline"
            ? "Demo baseline (some wrong answers)"
            : `Demo ${id}`,
      capabilities: { text: "supported" as const },
      metadata: { synthetic: true },
    }));
  }
  async probe(model: DiscoveredModel, signal: AbortSignal): Promise<DiscoveredModel> {
    await this.generate(
      { model, prompt: "Reply with OK.", maxOutputTokens: 16, timeoutMs: 10000 },
      signal,
    );
    return {
      ...model,
      availability: "callable",
      capabilities: { ...model.capabilities, text: "supported" },
    };
  }
  async generate(request: GenerationRequest, signal: AbortSignal): Promise<GenerationResult> {
    if (signal.aborted) throw new HelmError("Cancelled", "Fixture cancelled.");
    if (!this.modelIds.includes(request.model.modelId))
      throw new HelmError("ModelNotFound", "Unknown fixture model.");
    const text = await this.respond(request);
    if (signal.aborted) throw new HelmError("Cancelled", "Fixture cancelled.");
    return {
      text,
      elapsedMs: 0,
      inputTokens: unavailableMetric("fixture"),
      outputTokens: unavailableMetric("fixture"),
      parameters: {
        synthetic: true,
        requested: { maxOutputTokens: request.maxOutputTokens, temperature: request.temperature },
        effective: {
          maxOutputTokens: request.maxOutputTokens,
          temperature: request.temperature ?? "fixture-default",
        },
        unsupported: [],
      },
    };
  }
}
