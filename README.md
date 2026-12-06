# Operational Anomaly Assistant

Trial #5 (_Assistente AI per analisi di anomalie operative_) is a single-package TypeScript app for reviewing payment and operational transaction CSVs. Detection is deterministic and runs first. Gemini synthesis runs second, and only after a deterministic verifier accepts the structured output.

The app runs end to end with no API key. Missing `GEMINI_API_KEY` selects Demo Mode, which uses the same JSON schema as Gemini and a deterministic narrative generator.

## Quick start

Requires Node.js 22+ (`engines.node` is `>=22.23.1`) and pnpm 12+ (`packageManager` is `pnpm@12.11.2`).

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts the TanStack Start SPA (Vite 8, Nitro) immediately. With an empty or absent `GEMINI_API_KEY`, the server never calls Gemini. Analysis runs use Demo Mode.

Optional live Gemini configuration:

```bash
cp .env.example .env
```

`.env.example` documents:

| Variable         | Meaning                                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY` | Leave empty for Demo Mode. When set, and `DEMO_MODE` is `auto`, synthesis uses Gemini. The key stays on the Node server.                                              |
| `GEMINI_MODEL`   | Default `gemini-2.5-flash`.                                                                                                                                           |
| `DEMO_MODE`      | `auto` uses Gemini when `GEMINI_API_KEY` is set and Demo Mode otherwise. `true` forces Demo Mode even when a key is configured. Any other value fails env validation. |

Production:

```bash
pnpm build && pnpm start
```

`pnpm start` runs `node --env-file-if-exists=.env .output/server/index.mjs` (Node >= 22.23.1). `.env` and `data/runs/` are gitignored. Copy `.env.example` rather than committing secrets.

## Bundled sample datasets

Three synthetic CSVs live in `samples/`. They contain no real PII. Load them by id through `analyzeSample` (`clean_baseline`, `incident_burst`, `corrupted_feed`). Canonical columns are `event_id,timestamp,account_id,type,amount,currency,status,country`.

| File                         | Rows | What it proves                                                                                                                                                                                                 |
| ---------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `samples/clean_baseline.csv` | 80   | Normal multi-account traffic. Default thresholds produce 0 anomalies.                                                                                                                                          |
| `samples/incident_burst.csv` | 115  | One incident that triggers `DUPLICATE_TRANSACTION`, `ABNORMAL_TRANSACTION`, `TOO_MANY_EVENTS`, and `REPEATED_FAILURES`.                                                                                        |
| `samples/corrupted_feed.csv` | 61   | Valid rows and real anomalies mixed with malformed timestamps, bad amounts, missing `account_id`, invalid statuses, and wrong column counts. Bad rows are quarantined and still surface in `data_limitations`. |

Upload limits are 5 MB and 20,000 data rows (`CSV_LIMITS`).

## Architecture and trade-offs

Each module exports one named function. Framework config files (`vite.config.ts`, `eslint.config.ts`) are the exception and use a default export. Pure-function tests sit next to the module (`<name>.test.ts`).

| Layer  | Path                             | Responsibility                                                                                                                                                                                                                                                                                                        |
| ------ | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine | `src/engine/`                    | Framework-free parsing, the four rules, fingerprints, triage preservation, false-positive rate, chart buckets, synthesis verification, deterministic narrative, hallucination simulation, Markdown and JSON reports.                                                                                                  |
| Server | `src/server/`                    | Env validation, Gemini client, atomic JSON run store (`data/runs/<uuid>.json`), sample loader, synthesis pipeline, and thin `createServerFn` endpoints under `src/server/functions/`.                                                                                                                                 |
| UI     | `src/components/`, `src/routes/` | Mantine 9 dashboard: `AppLayout`, `RunSidebar`, `SummaryStats`, `AnomalyCharts`, `DataQualityPanel`, `SynthesisPanel`, `AnomaliesTable`, `EvidenceDrawer`, plus `AppErrorBoundary`, `RootRenderErrorFallback`, and `RootDocument`. Page routes are not server-rendered (`tanstackStart({ spa: { enabled: true } })`). |

Server functions cover bootstrap, CSV upload, sample load, threshold re-run, triage update, synthesis regenerate, hallucination simulation, run fetch, and delete. Threshold edits re-parse the stored CSV, re-run `detectAnomalies`, keep triage entries whose fingerprint still matches, and mark the existing synthesis `stale: true`. Reports are `buildMarkdownReport` and `buildJsonReport`. Overall false-positive rate is `false_positive / (confirmed + false_positive)`. Until at least one anomaly is `confirmed` or `false_positive`, `computeFalsePositiveRate` returns `null`: `buildJsonReport` keeps that `null`, and the UI (`SummaryStats`) and `buildMarkdownReport` render it as `N/A`. Triage statuses are `unreviewed`, `confirmed`, `false_positive`, and `investigate`.

### Explicit assumptions

- The domain is payment and operational transactions. Required headers are `event_id`, `timestamp`, `account_id`, `amount`, `currency`, and `status`. `type` and `country` are optional.
- Headers are trimmed, lowercased, and matched through aliases: `tx_id` and `transaction_id` → `event_id`, `created_at` and `time` → `timestamp`, `customer_id` and `user_id` → `account_id`, `event_type` → `type`.
- `csv-parse/sync` keeps the exact 1-based CSV line number. Invalid rows go to `dataQuality.quarantinedRows` and stay out of numeric thresholds.
- Amounts are finite and `>= 0`. Currency is a 3-letter code. Status is `completed`, `failed`, `pending`, or `reversed`. Timestamps are ISO-8601.
- The Gemini prompt sends structured anomaly summaries and identifiers (`accountId`, row numbers, event counts, measured values, and thresholds). Raw CSV rows and free-text fields (`type`, `country`, raw row values, titles, and summaries) never reach the model. `GEMINI_API_KEY` is never sent to the browser.
- v1 is a single Node process with a local JSON store. There is no auth, no relational database, no streaming ingestion, and no learned anomaly model.

### Approaches considered

**Approach 1 — Pure `src/engine/` modules plus thin TanStack Start server functions (chosen).** CSV ingestion, the four detectors, fingerprinting, post-verification, deterministic fallback synthesis, and report generation live in framework-free modules. Node adapters and `createServerFn` entrypoints live in `src/server/`. The SPA calls those functions for runs, threshold re-runs, triage, and synthesis. A threshold change costs a local server round-trip of about 5–20 ms. The payoff is one source of truth on Node (`csv-parse` line numbers, the rule engine, the verifier, and the disk store), no duplicated client and server logic, and Vitest tests that import `src/engine/` directly.

**Approach 2 — Browser-side detection, server-only AI and persistence (not chosen).** Parsing and all four rules would run in the browser so a threshold slider could update with no round-trip. Server functions would handle Gemini, verification, and disk. That needs a browser CSV parser instead of Node `csv-parse`, splits the domain across two runtimes, and forces the server to re-run detection anyway if it is going to trust line numbers.

**Approach 3 — Plain Vite SPA plus a standalone Hono API (not chosen).** A Vite + React + Mantine client would proxy to a separate Hono process (`node --watch` in development). Routes would be explicit REST, with two dev and build entrypoints and hand-maintained request types. TanStack Start in SPA mode keeps client-only rendering and removes that second process. Hono, `tsx`, `concurrently`, and Cloudflare/Wrangler are out of scope.

## Detection rules

Defaults live in `DEFAULT_THRESHOLDS` (`src/engine/schemas.ts`). `ABNORMAL_TRANSACTION` uses `median + madMultiplier * 1.4826 * MAD` (`MAD_CONSISTENCY_FACTOR` is `1.4826`).

| Rule                    | Meaning                                                                                        | Defaults                                                             | Guards                                                                                                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DUPLICATE_TRANSACTION` | Repeated `event_id`, or the same `account_id`, `amount`, and `currency` inside a short window. | `duplicateWindowSeconds = 60`                                        | Exact id duplicates collapse into one anomaly that lists every line. Near-duplicates require the same account, exact amount, and same currency inside the window.                                    |
| `ABNORMAL_TRANSACTION`  | Amount above a hard cap, or above the per-currency MAD bound.                                  | `abnormalHardCap = 10000`, `madMultiplier = 5`, `minSampleSize = 10` | Statistics are per currency. The MAD check is skipped when that currency has fewer than `minSampleSize` valid rows or `MAD === 0`, so the hard cap is the only check. Amounts are not FX-normalized. |
| `TOO_MANY_EVENTS`       | One account emits too many events in a rolling window.                                         | `maxEventsInWindow = 5`, `eventWindowMinutes = 10`                   | Overlapping windows for the same account merge into one burst.                                                                                                                                       |
| `REPEATED_FAILURES`     | One account records repeated `failed` transactions in a rolling window.                        | `minFailuresInWindow = 3`, `failureWindowMinutes = 15`               | A single failure is ignored. Overlapping bursts merge. Metadata records whether a `completed` transaction followed inside the window.                                                                |

Each anomaly carries `id` (`ANM-001`, …), a deterministic `fingerprint`, `rule`, `severity` (`low` \| `medium` \| `high`), measured and threshold values, 1-based `rowNumbers`, and up to 20 `evidenceRows`.

## AI reliability and anti-hallucination controls

The provider receives structured JSON only: run name, active thresholds, data-quality counts (`totalRows`, `validRows`, `quarantinedCount`, `issueCountsByReason`), and at most 50 anomaly summaries ranked by severity. Each anomaly item is `{ id, rule, severity, measuredValue, thresholdValue, unit, accountId, rowNumbers, eventCount, timestampStart, timestampEnd }`. Raw CSV rows, quarantined row bodies, and free-text fields (`type`, `country`, raw row values, `title`, `summary`, `metadata`, and `eventIds`) never reach the model.

Gemini (`createGeminiSynthesisProvider`) calls `@google/genai` with `temperature: 0.2`, `responseMimeType: "application/json"`, a response schema, and a 15-second timeout. Output is parsed with Zod into:

```ts
{
  measured_facts: Array<{ statement: string; anomaly_ids: string[] }>;
  hypotheses: Array<{
    hypothesis: string;
    related_anomaly_ids: string[];
    suggested_check: string;
  }>;
  data_limitations: string[];
}
```

`verifySynthesis` runs on Gemini output, Demo Mode output, and the hallucination simulation:

1. **ID grounding.** Every cited anomaly id in `measured_facts` and `hypotheses` must exist on the run. When the run has anomalies, each measured fact must cite at least one valid id.
2. **Numeric grounding.** Numbers, percentages, and amounts in `measured_facts` must match the computed allowlist (row counts, anomaly totals, per-rule counts, each anomaly’s `measuredValue` and `thresholdValue`, row numbers, and rounded variants). Tolerance is `0.01`.
3. **Fact versus hypothesis.** Causal or speculative wording inside `measured_facts` is rejected (`caused by`, `due to`, `because`, `fraud`, `attack`, `bug`, `likely`, `probably`, `suggests`, and the related phrases in `verifySynthesis`). Those claims belong in `hypotheses`.
4. **Data-quality honesty.** The Gemini prompt asks the model, when `quarantinedCount > 0`, to mention the excluded rows in `data_limitations`. `verifySynthesis` does not check that wording. It only rejects an empty `data_limitations` array in that case (`MISSING_DATA_LIMITATION`).

Violation codes are `UNKNOWN_ANOMALY_ID`, `MISSING_ANOMALY_CITATION`, `UNGROUNDED_NUMBER`, `CAUSAL_LANGUAGE_IN_FACT`, `MISSING_DATA_LIMITATION`, and `INVALID_RESPONSE_FORMAT`.

`runSynthesisPipeline` retries once when Gemini returns invalid JSON or a schema mismatch (`SynthesisFormatError`, recorded as `INVALID_RESPONSE_FORMAT`) or when `verifySynthesis` rejects the payload. That retry includes the caught violations. If the second attempt still fails verification, or errors, the pipeline stores `generateDeterministicSynthesis` with `attempts: 2`. A timeout, network failure, or API/rate-limit error on the first call is not retried: fallback is immediate with `attempts: 1`. The audit record stores `provider`, `mode` (`gemini` \| `demo` \| `fallback`), `attempts`, `verifierPassed`, `violationsCaught`, and `fallbackReason`.

**Simulate Hallucination** is read-only. `simulateHallucinationFn` runs a fixed bad payload through the real verifier against the active run: invented id `ANM-999`, fabricated count `947`, and the measured fact “likely caused by a fraudulent attack”, with empty `data_limitations`. The response includes `caughtViolations`, the simulated payload, and a verified deterministic fallback. The call does not write `data/runs/` and does not change the run’s persisted `synthesis`, so exports stay clean.

## Testing and quality gates

v1 tests are colocated pure functions. There are no React or UI unit tests and no integration tests. Playwright end-to-end tests are planned next. Gates run offline with no API key and no network:

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm sheriff
pnpm format:check
```

| Script              | What it enforces                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm test`         | Vitest (`vitest run`). Parsing (line numbers, BOM/CRLF, aliases, quarantine, size limits), all four rules, the three sample CSVs, fingerprints and triage preservation, false-positive rate and chart buckets, verifier and fallback, hallucination simulation, Markdown and JSON reports, env parsing, synthesis retry/fallback, and the atomic run store (including path-traversal rejection). |
| `pnpm typecheck`    | `tsc` with strict TypeScript 5.9.3 (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, and the rest of the locked `tsconfig.json`).                                                                                                                                                                                                                               |
| `pnpm lint`         | `eslint --max-warnings=0` (Sheriff, `eslint-plugin-zod`, `@limegrass/eslint-plugin-import-alias` for `@/*`, `@tanstack/eslint-plugin-router`).                                                                                                                                                                                                                                                   |
| `pnpm sheriff`      | `@sherifforg/cli` dependency and config checks.                                                                                                                                                                                                                                                                                                                                                  |
| `pnpm format:check` | Prettier (`--experimental-cli`) with `@prettier/plugin-oxc` and `prettier-plugin-packagejson`.                                                                                                                                                                                                                                                                                                   |

`pnpm build` produces the Nitro server bundle used by `pnpm start`.

## Known limitations and production monitoring

Residual failure modes in v1:

1. Behavior outside the four explicit rules is invisible. Slow drain patterns and geographic impossible travel are examples.
2. `hypotheses` are free-form interpretations. They are stored apart from `measured_facts` and each one includes `suggested_check`, but a plausible hypothesis can still be wrong if the operator skips that check.
3. `abnormalHardCap` is a single global number. Cross-currency amounts are not FX-normalized, so a routine amount in one currency can look abnormal next to another.
4. `data/runs/` is one JSON file per run on a single node, written with a temp file and rename. Concurrent multi-operator writes are out of scope.

Production detection and monitoring:

1. Track per-rule precision and false-positive rate from operator triage labels. Alert when any rule’s false-positive rate exceeds about 20%.
2. Log verifier rejection rate, retry rate, and fallback rate as structured telemetry so a model or prompt change shows up as a regression.
3. Keep a versioned golden dataset of labeled true anomalies and benign edge cases, and run it in CI whenever rules or prompts change. The three files in `samples/` are the demo seed for that set.
4. Replace `data/runs/` with Postgres or SQLite plus an audit-log table, and add latency, token usage, and error-code metrics behind the existing `RunStore` interface (`createRunStore`).
