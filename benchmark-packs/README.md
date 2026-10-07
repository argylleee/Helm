# Bundled benchmark fixtures

The four original Helm generations contain 32 tasks each (24 anchors and 8 dynamic tasks). Their original question text and reference answers are dedicated to the public domain under CC0-1.0. Application code uses its separate MIT license.

Each task carries the source, license and a derivation or literal reference answer. The initial references were checked against elementary arithmetic, logical implications, ECMAScript language semantics, or the exact requested JSON/text. Coding tasks read short JavaScript expressions; Helm never executes their snippets or model output. The data is a small, transparent baseline, not a validated proxy for repository repair, deep reasoning, or all instruction-following behavior. No benchmark scores are supplied in these packs.

References are public and can be contaminated by model training or memorization. Dynamic denotes a task eligible for rotation, not a secret or newly generated task. All generation and task IDs/versions are immutable; revisions require new versions. The SHA-256 generation digest covers compact JSON serialization of the schema-normalized object excluding its digest. Every pack passes runtime schemas, category/identity/prompt uniqueness checks and reference-evaluator tests before use.

Registry transport is optional. `manifest.json` is the exact signed UTF-8 JSON byte sequence; `manifest.sig` is a detached Ed25519 signature encoded as base64. The manifest uses the published schema and references simple JSON filenames, byte counts and SHA-256 digests. Release keys are supplied by trusted application configuration, never by the downloaded manifest. No production endpoint or signing key is included.

The tests generate ephemeral keys to exercise authenticated installation and corruption. Those keys and mock releases are fixtures only, not a production trust root. Automatic installation updates the active generation pointer only after verification; rollback preserves cached definitions and the release high-water mark.
