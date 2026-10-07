import { defineConfig } from "vitest/config";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
const temp = resolve("tmp/tests");
mkdirSync(temp, { recursive: true });
process.env.TEMP = temp;
process.env.TMP = temp;
process.env.TMPDIR = temp;
export default defineConfig({ test: { include: ["tests/**/*.test.{ts,tsx}"], testTimeout: 45000, fileParallelism: false } });
