# Security, privacy and recovery

No model-produced code or remote evaluator code executes on the host. Registry tasks are validated JSON with a fixed evaluator allowlist. Model text is untrusted: terminal controls are removed, Markdown is escaped, HTML is escaped and has a restrictive content policy without scripts/external assets. Prompts contain curated pack data only; Helm does not scan private workspaces or agent credential stores.

Environment credentials remain out of config, snapshots and reports. Registry trust accepts Ed25519 public keys only. Full response storage is off by default, and reports exclude raw outputs even when local retention is enabled. Keep the application-data directory private if enabling retention. No telemetry exists.

HTTP calls use explicit network policy, refuse redirects, bound body size and time, and map errors to safe structured messages. Remote model execution requires authorization; uncertain locality is treated as remote. Offline permits configured loopback servers, which remain independently operated software. Call cancellation does not promise a provider will reverse billing or stop server-side computation.

SQLite runs in a worker with foreign keys, WAL, busy timeout, transactions, prepared statements, defensive mode and disabled extensions. Completed task records remain durable on cancellation. Recovery uses closed/dead owners and conservative heartbeat checks; PID reuse can delay automatic recovery rather than incorrectly interrupting an active run. A newer schema is opened read-only. Migrations make a SQLite backup and roll back on failure.

To inspect a backup without modifying current history, stop the affected Helm process, create a **new empty data directory**, copy `history.db.pre-v1.backup` to that directory as `history.db`, then use `--data-dir <new-directory>`. Leave the original database and WAL/SHM sidecars intact. The isolated restoration test verifies remigration of the backup. Do not copy a live database file as a backup.

Registry installation authenticates manifest bytes using a pinned public key, checks pack SHA-256/size/schema/evaluator/task/generation invariants, and commits an active pointer atomically. Cached external packs are authenticated again on read. Rollback explicitly selects an existing verified generation and does not rewrite history. A failed/crashed update may leave inactive immutable cache files. A stale writer lock fails safely; after confirming no Helm update process remains, an administrator may remove the exact `registry/write.lock` file. Automatic lock removal is intentionally avoided.

Installer writes only an explicitly selected project host path, rejects symlinks/collisions, previews diffs, and requires `--yes` for mutation. Replacements require `--replace` and preserve backups. Uninstall refuses edited or unowned files. No global host installation or permission grants occur automatically.

Public release additionally requires a supported Node patch security review, dependency audit/license review, actual npm identity ownership, production registry key stewardship, and live/cross-platform evidence. Vulnerability audit results are snapshots, not permanent assurances.
