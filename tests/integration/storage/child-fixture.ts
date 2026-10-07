import { SqliteStore } from "../../../src/storage/index.js";
import type { RunRecord } from "../../../src/domain/contracts.js";
const store = new SqliteStore(process.argv[2]!);
process.on("message", async (run: RunRecord) => {
  await store.beginRun(run);
  process.send?.("ready");
});
