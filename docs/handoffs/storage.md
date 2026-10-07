# Storage handoff

Base a5e997d. Owned src/storage/**, tests/integration/storage/**, this handoff.

SqliteStore(dbPath) implements frozen ResultStore. Dedicated correlated worker requests isolate DatabaseSync from the event loop. Compiled production workers and tsx development workers verified. Migration 1: FK, WAL, busy_timeout=5000, defensive mode, no extensions, atomic migrations/trials/finalization, normalized run/model/generation references, immutable generations/tasks/release membership, task digest checks, unique provider/model/task/trial identity, reserved recommendations table. Disk migration backs up via SQLite backup; unknown newer schema opens read-only with write diagnostics. Compatible table layouts required for read-only history reads.

Original discovery model snapshots remain in run_models; final JSON can contain probed snapshots. Other run definitions remain immutable. Caller is responsible for sanitizing environment/metadata/evidence; rawResponse persists only when caller explicitly supplies it. Frozen contract has no signature/provenance/recommendation persistence arguments.

Recovery never retries calls. Closed owner recovers immediately. Unknown owners recover only after heartbeat older than 30sec AND demonstrably dead PID. Live PIDs/PID reuse/permission errors preserve records conservatively. Owner UUID+PID, heartbeat 10sec. A crashed worker in a still-running main process conservatively stays running until that process exits. Two active stores do not interrupt each other.

Windows Node24.12 verification: tsc --noEmit passed; tsc build passed; biome lint zero diagnostics; formatter applied owned paths. Vitest 8/8 passed: worker responsiveness, disk/memory persistence, null metrics/privacy, duplicates/FK/digest, generation immutability, concurrent-owner recovery, newer schema read-only, migration rollback, final probe snapshots. Compiled memory-worker initialized/listed []/closed. SQLite experimental warning is stderr.

No real user DB/secrets. Linux/macOS, forced-kill cross-process recovery, backup restoration not yet tested. Parent reruns full checks after integration.

Review follow-up: 10/10 Windows tests now pass, including forced process kill with stale-owner recovery and restoring/remigrating a SQLite backup preserving fixture data. Finalization permits probed snapshots but rejects provider/model identity changes. Typecheck and lint zero diagnostics. Linux/macOS remain unverified.
