import type { Task, Evaluation, Evaluator } from "../domain/contracts.js";

const normalized = (text: string): string => text.trim().replace(/\s+/g, " ").toLowerCase();
export function evaluate(task: Task, text: string): Evaluation {
  const config = task.evaluator;
  if (config.type === "exact") {
    const matches = config.normalize
      ? normalized(text) === normalized(config.expected)
      : text.trim() === config.expected;
    return {
      valid: true,
      correctness: Number(matches),
      evidence: [matches ? "Reference answer matched" : "Reference answer did not match"],
    };
  }
  if (config.type === "constraints") {
    const checks = [
      ...config.includes.map((value) => ({
        pass: text.includes(value),
        label: `Required inclusion: ${value}`,
      })),
      ...config.excludes.map((value) => ({
        pass: !text.includes(value),
        label: `Forbidden inclusion: ${value}`,
      })),
      ...(config.maxWords
        ? [
            {
              pass: text.trim().split(/\s+/).filter(Boolean).length <= config.maxWords,
              label: `Word limit: ${config.maxWords}`,
            },
          ]
        : []),
    ];
    return {
      valid: true,
      correctness: checks.length ? checks.filter((check) => check.pass).length / checks.length : 1,
      evidence: checks
        .slice(0, 20)
        .map((check) => `${check.pass ? "PASS" : "FAIL"} ${check.label}`),
    };
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      return { valid: true, correctness: 0, evidence: ["Output is not a JSON object"] };
    const object = parsed as Record<string, unknown>;
    const exactKeys =
      config.allowExtra || Object.keys(object).length === Object.keys(config.expected).length;
    const values = Object.entries(config.expected).every(
      ([key, value]) => Object.hasOwn(object, key) && object[key] === value,
    );
    return {
      valid: true,
      correctness: Number(exactKeys && values),
      evidence: [
        exactKeys && values
          ? "JSON field types and reference values matched"
          : "JSON schema or reference values did not match",
      ],
    };
  } catch {
    return { valid: true, correctness: 0, evidence: ["Output is not valid JSON"] };
  }
}
export const deterministicEvaluator: Evaluator = { id: "builtin", version: "1.0", evaluate };
