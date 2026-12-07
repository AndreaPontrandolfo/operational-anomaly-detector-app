# Operational Anomaly Assistant

Trial #5 (_Assistente AI per analisi di anomalie operative_) is a TypeScript application for analyzing payment and operational transaction CSVs. Deterministic validation and rule detection run first; Gemini synthesis runs second and is gated by a deterministic post-verifier.

The app runs end to end with no API key. When `GEMINI_API_KEY` is absent or empty, it runs in reproducible offline **Demo Mode**, using the exact same JSON schema and verifier pipeline.

## Quick start

Requires Node.js 26+ (`>=26.14.0`) and pnpm 12+ (`pnpm@12.11.2`, configured to auto-manage Node via `pnpm-workspace.yaml`).

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts the TanStack Start SPA (Vite 8 + Nitro) on `http://localhost:3000`. With no `GEMINI_API_KEY`, runs use Demo Mode automatically.

### Optional live Gemini setup

```bash
cp .env.example .env
```

Set `GEMINI_API_KEY` in `.env` and restart `pnpm dev`. Both `pnpm dev` (via Node's built-in `process.loadEnvFile()`) and `pnpm start` load `.env` automatically. `.env` and `data/*.db*` are gitignored.

| Variable         | Meaning                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `GEMINI_API_KEY` | Leave empty for Demo Mode. When set with `DEMO_MODE=auto`, synthesis uses Gemini. Stays server-side only.    |
| `GEMINI_MODEL`   | Default `gemini-2.5-flash`.                                                                                  |
| `DEMO_MODE`      | `auto` (Gemini if key is set, else Demo Mode) or `true` (force Demo Mode). Any other value fails validation. |

### Production build

```bash
pnpm build && pnpm start
```

## 2-minute demo walkthrough

1. Start the app (`pnpm dev`) and open `http://localhost:3000`. On an empty database, **Overview** shows an empty state with a link to **New Analysis**.
2. Go to **New Analysis** (`/new-analysis`) and run **Corrupted Feed** (built-in sample).
3. On the run page (`/runs/<runId>`):
   - Check **Summary** and **Rule Thresholds Used** (right-side drawer showing the immutable threshold snapshot for that run).
   - Compare **Verified Facts** (grounded counts and rule rollups) against **AI Synthesis** (unverified hypotheses, suggested checks, **Data Limitations**, and **Verification Audit**).
   - Inspect the **Malformed Rows** table (filter by reason code or search) and the **Anomalies** table.
4. Click any anomaly row (or any `ANM-xxx` badge) to open its detail page (`/runs/<runId>/anomalies/<anomalyId>`). Review **Evidence Rows**, change **Human Triage** (`Confirmed`, `False positive`, or `Under scrutiny`), and click **Save Triage**.
5. Return to the run or **Overview** (`/`) to see the live **False-Positive Rate** update, or export the run as **Markdown** or **JSON** from **Export Report** / **History**.
6. Optionally upload `samples/heavy_anomalies.csv` (232 rows, 45 anomalies across all 4 rules) or adjust workspace defaults in **Settings** (`/settings`) before running a new analysis.

## Sample datasets

Four synthetic CSVs live in `samples/` with zero real PII. Canonical headers are `event_id,timestamp,account_id,type,amount,currency,status,country`.

| File                          | Rows | Purpose                                                                                                                                                            |
| ----------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `samples/clean_baseline.csv`  | 80   | Normal multi-account traffic. Default thresholds produce 0 anomalies and 0 malformed rows.                                                                         |
| `samples/incident_burst.csv`  | 115  | Triggers all four rules (`DUPLICATE_TRANSACTION`, `ABNORMAL_TRANSACTION`, `TOO_MANY_EVENTS`, `REPEATED_FAILURES`).                                                 |
| `samples/corrupted_feed.csv`  | 61   | Mixes valid transactions and real anomalies with 9 malformed rows (bad timestamps, negative/NaN amounts, missing IDs, invalid status/currency, column mismatches). |
| `samples/heavy_anomalies.csv` | 232  | High-volume stress dataset with 45 anomalies across all 4 rules for testing grouping, filtering, and live LLM synthesis.                                           |

Upload limits are 5 MB and 20,000 data rows (`CSV_LIMITS`).

## Architecture and trade-offs

Each source module exports a single named function (except Vite/ESLint config files). Pure unit tests sit next to their modules (`<name>.test.ts`).

| Layer  | Path                             | Responsibility                                                                                                                                                                                                                                                                          |
| ------ | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine | `src/engine/`                    | Framework-free CSV parsing, malformed-row validation, the 4 anomaly rules, false-positive rate, chart buckets, historic overview aggregation, synthesis post-verifier, deterministic synthesis, and Markdown/JSON report builders.                                                      |
| Server | `src/server/`                    | Env loading, Gemini client (`@google/genai`), built-in `node:sqlite` persistence (`data/app.db` for runs and workspace settings), sample loader, synthesis retry/fallback pipeline, and Zod-validated TanStack Start `createServerFn` endpoints.                                        |
| UI     | `src/components/`, `src/routes/` | Client-only Mantine 9 SPA (`tanstackStart({ spa: { enabled: true } })`): **Overview** (`/`), **New Analysis** (`/new-analysis`), **History** (`/history`), **Settings** (`/settings`), **Run Overview** (`/runs/$runId`), and **Anomaly Detail** (`/runs/$runId/anomalies/$anomalyId`). |

### Key design decisions

- **Single Node runtime (TanStack Start SPA mode):** CSV parsing (`csv-parse/sync` with exact 1-based line numbers), detection rules, verification, and SQLite persistence all live in one Node process with no separate backend framework (`Hono`/`tsx`/`concurrently` avoided) and no duplicated client/server domain logic.
- **Built-in `node:sqlite` (`data/app.db`):** Stores runs and workspace settings in a single WAL-mode SQLite file with zero native DB dependencies (and `:memory:` in tests).
- **Immutable runs with threshold snapshots:** Workspace thresholds are managed in `/settings` and snapshotted onto each run at creation time. Saved runs are never mutated except for human triage updates.
- **Raw CSV is not persisted:** Only parsed data-quality reports, detected anomalies (with capped evidence rows), synthesis, and triage are stored.

### Explicit assumptions

- Required headers: `event_id`, `timestamp`, `account_id`, `amount`, `currency`, `status`. Optional: `type`, `country`.
- Header aliases are normalized automatically (`tx_id`/`transaction_id` → `event_id`, `created_at`/`time` → `timestamp`, `customer_id`/`user_id` → `account_id`, `event_type` → `type`).
- Invalid rows go to `dataQuality.malformedRows` with exact 1-based line numbers and reason codes, and are excluded from all numeric calculations.
- Amounts must be finite and `>= 0`; currencies are 3-letter codes; statuses are `completed`, `failed`, `pending`, or `reversed`; timestamps are ISO-8601.
- Triage statuses are `unreviewed`, `confirmed`, `false_positive`, and `under_scrutiny`. False-positive rate is `false_positive / (confirmed + false_positive)`, rendered as `N/A` (`null` in JSON) until at least one anomaly is `confirmed` or `false_positive`.

## Detection rules

Defaults live in `DEFAULT_THRESHOLDS` (`src/engine/schemas.ts`). `ABNORMAL_TRANSACTION` uses `median + madMultiplier * 1.4826 * MAD`.

| Rule                    | Trigger                                                                                  | Defaults                                                             | Guards                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `DUPLICATE_TRANSACTION` | Repeated `event_id`, or same `account_id` + `amount` + `currency` within a short window. | `duplicateWindowSeconds = 60`                                        | Exact ID duplicates collapse into one anomaly listing every CSV line.                                                           |
| `ABNORMAL_TRANSACTION`  | Amount above hard cap or above per-currency MAD bound.                                   | `abnormalHardCap = 10000`, `madMultiplier = 5`, `minSampleSize = 10` | Per-currency stats; MAD skipped when valid sample `< minSampleSize` or `MAD === 0` (hard cap still applies). Not FX-normalized. |
| `TOO_MANY_EVENTS`       | Single account exceeds event limit in a rolling window.                                  | `maxEventsInWindow = 5`, `eventWindowMinutes = 10`                   | Overlapping windows merge into one burst.                                                                                       |
| `REPEATED_FAILURES`     | Single account records repeated `failed` transactions in a rolling window.               | `minFailuresInWindow = 3`, `failureWindowMinutes = 15`               | Isolated failures ignored; overlapping bursts merge; tracks whether a `completed` event followed.                               |

## AI reliability and anti-hallucination controls

1. **Minimal structured input:** Gemini receives only structured JSON (`runName`, `thresholds`, data-quality counts/reason totals, and up to 50 severity-ranked anomaly summaries). Raw CSV text, malformed row bodies, and free-text fields (`type`, `country`, raw values) never reach the model.
2. **Schema-constrained output:** `@google/genai` is called with `temperature: 0.2`, `responseMimeType: "application/json"`, a response schema, and a 15-second timeout, then validated with Zod (`SynthesisContentSchema`) into `measured_facts`, `hypotheses`, and `data_limitations`.
3. **Deterministic post-verifier (`verifySynthesis`):**
   - **Completeness & ID grounding:** Requires non-empty `measured_facts` (and non-empty `hypotheses` when anomalies exist), verifies every cited `ANM-xxx` ID exists, and requires anomaly ID citations on every hypothesis and anomaly fact (grounded malformed-row summary facts may use `anomaly_ids: []`).
   - **Scoped numeric grounding:** Every number in `measured_facts` must match the run's computed numeric allowlist (tolerance `0.01`). CSV row numbers are excluded from the general numeric allowlist and only permitted inside explicit `line`/`row` references to actual anomaly rows.
   - **Fact vs. hypothesis separation:** Rejects causal/speculative language (`caused by`, `due to`, `because`, `fraud`, `attack`, `bug`, `likely`, `probably`, `suggests`, etc.) inside `measured_facts`.
   - **Data-quality honesty:** Requires `data_limitations` to explicitly acknowledge malformed/excluded rows when `malformedCount > 0`.
4. **Retry and automatic fallback (`runSynthesisPipeline`):** On invalid JSON, schema mismatch, or verifier rejection, Gemini is retried **once** with the exact violation list appended. If the retry fails — or on timeout/network/API error — the pipeline falls back automatically to `generateDeterministicSynthesis` and records the full audit trail (`provider`, `mode`, `model`, `attempts`, `verifierPassed`, `violationsCaught`, `fallbackReason`).

## Testing and quality gates

All checks run offline with no API key or network:

```bash
pnpm merge-checks
```

Individual scripts:

| Script              | What it checks                                                                                                                                                                                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`         | Vitest (`vitest run`) — colocated pure unit tests for CSV parsing, all 4 rules, bundled samples, false-positive rate, rule breakdown, timeline buckets, historic overview, verifier, deterministic synthesis, Markdown/JSON reports, env parsing, retry/fallback pipeline, SQLite stores, and breadcrumbs. |
| `pnpm typecheck`    | Strict TypeScript 5.9.3 (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`).                                                                                                                                                                                                |
| `pnpm lint`         | `eslint --max-warnings=0` (Sheriff, `eslint-plugin-zod`, `@limegrass/eslint-plugin-import-alias`, `@tanstack/eslint-plugin-router`).                                                                                                                                                                       |
| `pnpm sheriff`      | `@sherifforg/cli` dependency and config checks.                                                                                                                                                                                                                                                            |
| `pnpm format:check` | Prettier (`--experimental-cli`) with `@prettier/plugin-oxc`.                                                                                                                                                                                                                                               |
| `pnpm build`        | Production Nitro + SPA build.                                                                                                                                                                                                                                                                              |

## Known limitations and production monitoring

### Residual failure modes

1. **Rule blind spots:** Patterns outside the four explicit rules (e.g. slow drains, impossible travel) are not detected.
2. **Flat numeric allowlist:** `verifySynthesis` validates that numbers in `measured_facts` exist in the run's computed allowlist, not that a number is paired with the right attribute (e.g. swapping two anomalies' values).
3. **Free-form hypotheses:** Numbers inside `hypotheses` are not checked against the numeric allowlist (only anomaly IDs are verified).
4. **Input surface:** While raw CSV rows never reach Gemini, `runName` (filename) and `accountId` strings do; output remains schema- and verifier-gated.
5. **Cross-currency & concurrency:** `abnormalHardCap` is not FX-normalized, and `data/app.db` is single-node SQLite with no auth or multi-writer concurrency.

### Production detection and monitoring

1. **False-positive telemetry:** Track per-rule precision and false-positive rate from human triage labels; alert when any rule exceeds ~20%.
2. **AI reliability metrics:** Log verifier rejection rate, retry rate, fallback rate, latency, and token usage so prompt or model regressions surface immediately.
3. **Golden evaluation set in CI:** Maintain labeled true-positive and benign edge-case CSVs (seeded from `samples/`) to gate rule and prompt changes.
4. **Storage scaling:** Swap `createRunStore` / `createSettingsStore` behind their interfaces from local SQLite to Postgres when moving beyond single-node usage.
