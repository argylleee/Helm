# Data and Storage Schemas — Contract Sketch

Use Zod (runtime) + inferred TypeScript types; publish JSON Schema versions for task packs and JSON report output.

## Tables/entities

- `schema_migrations(version, applied_at)`
- `providers(provider_id, adapter_version, observed_at, metadata_json)`
- `models(provider_id, model_id, snapshot_hash, availability, capabilities_json, metadata_json, observed_at)`
- `registry_releases(registry_version, manifest_digest, signature_key_id, verified_at, cache_path)`
- `benchmark_generations(generation_id, suite_id, manifest_digest, scoring_version, created_at)`
- `tasks(task_id, task_version, generation_id, role, evaluator_id, evaluator_version, digest, snapshot_json)`
- `runs(run_id, created_at, finished_at, generation_id, runtime_version, status, config_json, environment_json)`
- `run_models(run_id, provider_id, model_id, model_snapshot_json, status)`
- `task_trials(run_id, provider_id, model_id, task_id, trial_index, status, correctness, raw_response_ref_or_blob, normalized_output_json, metrics_json, error_json, started_at, finished_at)`
- `recommendations(run_id, policy_version, scope_json, evidence_json, generated_at)`

These are illustrative; Plan Mode must produce migration plan and referential constraints before implementation.

## Integrity rules

- Transactions for each persisted trial and finished-run marker.
- `UNIQUE(run_id, model_id, task_id, trial_index)` or equivalent including provider.
- Never silently overwrite historical task definitions.
- Preserve `null` for unknown metrics; distinguish unknown from zero.
- WAL/busy-timeout policy with single writer; migration backup and rollback instructions.
- Redact secrets from config, events, raw outputs by default; opt-in response retention and retention policy. Provenance/evidence must remain auditable without unnecessarily storing confidential prompts.
- Separate immutable **benchmark metadata** from mutable operational statuses.

## JSON output contract example (not real scores)

```json
{
  "schemaVersion": "1.0",
  "runId": "example-id",
  "suiteGeneration": "coding-example",
  "status": "completed",
  "tested": [{"provider":"ollama","model":"example-model","correctness":0.84,"latencyMsMedian":1200,"inputTokens":null,"coverage":{"completed":10,"scheduled":10}}],
  "recommendation": {"model":"example-model","criterion":"highest correctness among valid runs","evidence":"10/10 tasks completed","limitation":"example only; sample may be inadequate"}
}
```

`schemaVersion` and field naming pinned by contract tests. Raw response storage can be disabled without preventing aggregate auditing; if disabled, record digest and scoring evidence as possible.
