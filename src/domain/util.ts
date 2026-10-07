import { createHash } from "node:crypto";
import { stripVTControlCharacters } from "node:util";
export const digest = (value: string | Uint8Array): string =>
  createHash("sha256").update(value).digest("hex");
export const objectDigest = (value: unknown): string => digest(JSON.stringify(value));
export const unavailableMetric = (source: string) => ({
  value: null,
  source,
  unit: "tokens",
  reasonUnavailable: "Not supplied by provider",
});
export function sanitize(text: string): string {
  return [...stripVTControlCharacters(text)]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code === 9 || code === 10 || (code >= 32 && code !== 127);
    })
    .join("");
}
