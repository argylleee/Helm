import { createHash } from "node:crypto";
export const digest = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex");
export const objectDigest = (value: unknown): string => digest(JSON.stringify(value));
export const unavailableMetric = (source: string) => ({ value: null, source, unit: "tokens", reasonUnavailable: "Not supplied by provider" });
export function sanitize(text: string): string { return text.replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "").replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ""); }
