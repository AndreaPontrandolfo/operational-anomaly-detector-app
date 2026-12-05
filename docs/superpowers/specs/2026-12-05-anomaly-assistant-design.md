# Operational Anomaly Assistant — Design Document

**Date:** 2026-12-05  
**Scope:** Trial #5 (*Assistente AI per analisi di anomalie operative*)  
**Language:** English (UI, AI output, code, sample data, README)

---

## 1. Intent & Why

Build a complete, high-craft technical assessment solution for **Trial #5 (Operational Anomaly Assistant)** that will be evaluated on:
1. Problem decomposition, explicit assumptions, and trade-offs (25%)
2. Software architecture, separation of concerns, readability, testability, and state management (25%)
3. AI reliability, input/output validation, grounding, deterministic verification, fallback, uncertainty handling, and human review (25%)
4. Completeness, usability, documentation, and reproducible demo without an API key (15%)
5. Focused, well-motivated improvements that do not compromise core reliability (10%)

The solution must also stand up to a **live technical interview**, including a live demo, architecture defense, discussion of failure modes and production monitoring, and a live code modification (e.g., adding a new detection rule, tuning thresholds, or adding a new verifier rule).

Start with a clean, rock-solid v1 that nails every requirement and leaves clear extension points for later enrichments.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Deterministic detection first:** Parse payment/operational transaction CSVs with exact 1-based line numbers, quarantine malformed rows into a visible data-quality report, and run 4 explicit, configurable anomaly rules.
- **Strictly grounded AI synthesis:** Use Gemini (`gemini-2.5-flash`) with a strict JSON schema to synthesize **Measured Facts** separately from **Unverified Hypotheses** and **Data Limitations**, then run a deterministic post-verifier before showing results.
- **Reproducible offline experience:** Run end-to-end with zero API key via automatic Demo Mode, plus a **Simulate Hallucination** control so reviewers without a key can watch the verifier catch fabricated claims and trigger fallback live.
- **Human-in-the-loop triage with persistence:** Persist analysis runs and operator triage decisions (`Confirmed`, `False Positive`, `Investigate`, notes) to local JSON storage, compute live false-positive rates per rule, and export audited reports (Markdown / JSON).
- **Frontend-rich inspector UI:** Provide an intuitive Mantine 9 dashboard (`AppShell`, `Stat`, `@mantine/charts`, `mantine-datatable`, `DownloadTrigger`, slide-over Evidence Drawer) with one-click traceability from AI claims to exact CSV lines.
- **Fast offline test suite:** Verify parsing, all 4 rules, verifier guardrails, fallback behavior, and persistence in Vitest without requiring network access or an API key.

### Non-Goals (v1)
- Arbitrary CSV column-mapping UI (can be added later as an enrichment).
- Multi-user authentication, RBAC, or a relational database.
- Streaming / real-time event ingestion or background job queues.
- Machine learning / unsupervised black-box anomaly models.
- Server-side rendering (SSR) of UI routes.

### Anti-Goals (Failure Modes to Actively Prevent)
- Letting the LLM detect anomalies, read raw unvalidated CSVs, or invent anomaly IDs / numbers / causal claims presented as fact.
- Silently dropping malformed CSV rows or letting corrupted values skew statistical thresholds.
- Shipping a demo that errors out or looks broken when `GEMINI_API_KEY` is missing.
- Burying detection or verification logic inside React components or framework glue so live interview edits become fragile.
- Exposing `GEMINI_API_KEY` to the browser or committing `.env`, real PII, or local run files to Git.

---

## 3. Constraints & Locked-In Stack

Decided with the user (single standalone package — no monorepo):
- **Package manager:** `pnpm`
- **TypeScript:** `typescript@5.9.3` — standalone `tsconfig.json` modeled on `company-operations-portal` (`strict: true`, `exactOptionalPropertyTypes: true`, `noImplicitReturns: true`, `noFallthroughCasesInSwitch: true`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true`, `isolatedModules: true`, `allowImportingTsExtensions: true`, `erasableSyntaxOnly: true`, `noUncheckedSideEffectImports: true`, `module: "preserve"`, `moduleResolution: "bundler"`, `moduleDetection: "force"`, `target: "ESNext"`, `jsx: "react-jsx"`, `noEmit: true`, `incremental: true`, `tsBuildInfoFile: "node_modules/.cache/tsbuildinfo.json"`, `paths: { "@/*": ["./src/*"] }`).
- **App framework & compiler:** **TanStack Start in SPA mode** (`tanstackStart({ spa: { enabled: true } })` + `nitro`) on **Vite 8** with `resolve: { tsconfigPaths: true }` and `@vitejs/plugin-react` (`react({ compiler: true })`) backed by `oxc-transform-react` — zero SSR of page routes, single `pnpm dev` process, server functions (`createServerFn`) keep `GEMINI_API_KEY`, `csv-parse`, and local file persistence strictly on Node.
- **Explicitly excluded:** No monorepo, no SSR, no `tsx`, no `concurrently`, no Hono, no `@hono/vite-*`, no Cloudflare/Wrangler.
- **UI & Visualization:** `react` 19, `react-dom` 19, `react-error-boundary`, `@mantine/core` (v9.9+, including `AppShell`, `Stat`, `DownloadTrigger`), `@mantine/hooks`, `@mantine/charts`, `@mantine/dropzone`, `mantine-datatable`, `recharts`, `clsx`, `@tabler/icons-react`. Use Mantine's default theme, palette, and spacing for v1 (no custom theme overrides); import Mantine stylesheets via `.layer.css` with `@layer mantine, mantine-datatable;` in `src/styles.css`.
- **Backend, Validation & AI:** `csv-parse`, `zod`, `@google/genai`.
- **Linting, Formatting & Quality Tooling:**
  - **ESLint (v9 flat config in `eslint.config.ts` with `jiti`):** `eslint-config-sheriff` (`react: true`, `vitest: true`, `tsconfigRootDir: import.meta.dirname`), `@sherifforg/cli`, `eslint-plugin-zod` (`strict` + `stylistic`), `@limegrass/eslint-plugin-import-alias` (enforcing `@/*` imports with `relativeImportOverrides: [{ path: ".", depth: 0 }]`), and `@tanstack/eslint-plugin-router` (`flat/recommended`). Scripts: `lint` (`eslint --max-warnings=0`), `lint:fix`, `sheriff`, `typecheck` (`tsc`).
  - **Prettier:** `prettier`, `@prettier/plugin-oxc`, `prettier-plugin-packagejson` (`.prettierrc.json` + `.prettierignore`). Scripts: `format:check` and `format:write` using `--experimental-cli --cache --cache-location=node_modules/.cache/.prettiercache .`.
- **Testing:** `vitest`.
- **Environment & Secrets:** `.env` and `data/runs/` are gitignored; `.env.example` documents `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`), and `DEMO_MODE` (`auto` | `true`; `auto` uses Gemini whenever `GEMINI_API_KEY` is set and falls back to Demo Mode otherwise; `true` forces Demo Mode even if a key is configured, useful for live demos).

---

## 4. Architectural Approaches Considered

### Approach 1 — Pure `src/engine/` Modules + Thin TanStack Start SPA Server Functions *(Chosen)*
- Place CSV ingestion, data-quality validation, the 4 anomaly detectors, deterministic fingerprinting, AI post-verification, deterministic fallback synthesis, and Markdown/JSON report generation in pure, framework-free TypeScript modules under `src/engine/`.
- Place Node-only adapters (Gemini API client, local JSON run store, sample CSV loader, and TanStack Start `createServerFn` entrypoints validated with `zod`) under `src/server/`.
- The Mantine 9 React SPA calls typed server functions for creating runs, re-running rules with updated thresholds, saving triage edits, and triggering AI synthesis.
- **Trade-offs:** Changing rule thresholds incurs a tiny local server round-trip (~5–20ms) instead of running synchronously in the browser.
- **Why chosen:** Single source of truth on Node (`csv-parse` exact line numbers + rule engine + AI verifier + disk store), zero duplicated client/server logic, airtight server-side traceability, and trivial live interview edits with direct Vitest unit tests against `src/engine/`.

### Approach 2 — Browser-Side Detection + Server-Only AI & Persistence *(Considered, Not Chosen)*
- Parse CSVs and run all 4 anomaly rules in the browser for 0ms threshold slider feedback; call server functions only for Gemini synthesis, post-verification, and saving runs to disk.
- **Trade-offs:** Instant local threshold recalculation, **but** requires browser-compatible CSV parsing instead of Node-first `csv-parse`, splits domain logic across browser and server, and weakens verification guarantees (the server would have to trust client-computed anomalies and line numbers unless it re-ran detection anyway).

### Approach 3 — Plain Vite SPA + Standalone Hono API *(Considered, Not Chosen)*
- Build a standalone Vite + React + Mantine SPA proxied to a separate Hono HTTP server running via Node 22/24 native TypeScript (`node --watch` in dev, `tsc` for build).
- **Trade-offs:** Minimal framework conventions and explicit REST routes, **but** requires managing two separate dev/build entrypoints and manual client-server request typing. For a self-contained demo app, TanStack Start in SPA mode removes that glue while keeping client-only rendering.

---

## 5. System Design

### 5.1 Directory Structure & Module Convention
- **Module convention (decided by user):** Every function/component module exports **one named function** (no default exports except where framework config files like `vite.config.ts` / `eslint.config.ts` require one). Pure-function unit tests live **colocated** next to the module (`<name>.test.ts`). No React/UI unit tests and no integration tests in v1 (Playwright E2E tests deferred to post-v1).

```text
src/
  engine/                            # Pure, framework-free TypeScript (1 named fn/file + colocated .test.ts)
    schemas.ts                       # Zod schemas, DEFAULT_THRESHOLDS & inferred types
    parseTransactionsCsv.ts          # + .test.ts — csv-parse ingestion, aliases, row quarantine
    computeAnomalyFingerprint.ts     # + .test.ts — deterministic anomaly fingerprints
    preserveTriageAcrossRerun.ts     # + .test.ts — preserve triage across threshold re-runs
    detectAnomalies.ts               # + .test.ts — 4 explicit rules + configurable thresholds
    computeFalsePositiveRate.ts      # + .test.ts — overall FP rate (null when untriaged)
    computeRuleBreakdown.ts          # + .test.ts — per-rule triage breakdown for chart
    computeTimelineBuckets.ts        # + .test.ts — adaptive time buckets for chart
    verifySynthesis.ts               # + .test.ts — deterministic post-verifier for AI output
    generateDeterministicSynthesis.ts# + .test.ts — deterministic narrative (Demo Mode & fallback)
    runHallucinationSimulation.ts    # + .test.ts — synthetic flawed payload + real verifier demo
    buildMarkdownReport.ts           # + .test.ts — Markdown report builder
    buildJsonReport.ts               # + .test.ts — audited JSON report builder
  server/                            # Node-side adapters & TanStack Start server functions
    getServerEnv.ts                  # + .test.ts — validated env config
    sampleDatasets.ts                # Metadata list for the 3 bundled samples
    loadSampleCsv.ts                 # Reads bundled CSV from samples/
    createRunStore.ts                # + .test.ts — atomic JSON persistence under data/runs/<id>.json
    createGeminiSynthesisProvider.ts # @google/genai structured JSON provider + timeout
    runSynthesisPipeline.ts          # + .test.ts — provider -> verifier -> 1 retry -> fallback
    createAnomalyService.ts          # Wires engine + store + synthesis
    getDefaultAnomalyService.ts      # Lazy singleton server service instance
    functions/                       # Thin createServerFn endpoints (1 named export per file)
      getAppBootstrapFn.ts
      getRunFn.ts
      analyzeCsvFn.ts
      analyzeSampleFn.ts
      rerunThresholdsFn.ts
      updateTriageFn.ts
      regenerateSynthesisFn.ts
      simulateHallucinationFn.ts
      deleteRunFn.ts
  components/                        # Mantine 9 UI components (1 named component per file)
    AppErrorBoundary.tsx             # react-error-boundary wrapper around root outlet & key panels
    RootRenderErrorFallback.tsx      # Mantine Alert fallback using getErrorMessage
    RootDocument.tsx                 # HTML shell with ColorSchemeScript, mantineHtmlProps, HeadContent, Scripts
    AppLayout.tsx                    # AppShell header + sidebar navbar + DownloadTrigger export
    RunSidebar.tsx                   # Dropzone upload, sample loaders, Analysis History, Rule Thresholds
    SummaryStats.tsx                 # 4 Mantine Stat cards
    AnomalyCharts.tsx                # 2 @mantine/charts visualizations
    DataQualityPanel.tsx             # Collapsible quarantined rows alert & table
    SynthesisPanel.tsx               # Verified Facts vs Unverified Hypotheses + Simulate Hallucination
    AnomaliesTable.tsx               # mantine-datatable with filters & sorting
    EvidenceDrawer.tsx               # Slide-over CSV row evidence + triage controls
  routes/                            # TanStack Start SPA routes (__root.tsx + index.tsx dashboard)
  router.tsx                         # TanStack Router setup (getRouter)
  styles.css                         # @layer mantine, mantine-datatable; + base surface styling
samples/                             # 3 synthetic payment CSVs (clean, incident burst, corrupted feed)
data/runs/                           # Local persisted run JSON files (gitignored)
```

### 5.2 CSV Input Contract & Data Quality (`src/engine/csv.ts`)
- **Domain:** Payment / operational transactions (decided by user).
- **Canonical columns:** `event_id, timestamp, account_id, type, amount, currency, status, country`.
- **Header normalization (proposed):** Trim whitespace, lowercase, and accept common aliases (`tx_id` / `transaction_id` → `event_id`; `created_at` / `time` → `timestamp`; `user_id` / `customer_id` → `account_id`; `event_type` → `type`).
- **Parsing:** `csv-parse/sync` with `{ columns: true, info: true, relax_column_count: true, trim: true, skip_empty_lines: true }` so every row keeps its exact **1-based CSV line number** (`lineNumber`) and raw record.
- **File-level guards (proposed):**
  - Reject empty files or files missing required columns (`event_id`, `timestamp`, `account_id`, `amount`, `currency`, `status`) with a clear actionable error listing missing headers. `type` and `country` are optional columns (normalized and validated when present).
  - Enforce safe demo limits (max 5 MB / 20,000 rows) to prevent accidental browser/server hangs.
- **Row-level validation & quarantine:**
  - Validate each row with Zod: non-empty `event_id` and `account_id`, valid parseable ISO-8601 `timestamp`, finite `amount >= 0`, 3-letter ISO-style `currency` code (uppercased, e.g., `USD`, `EUR`), `status` in `["completed", "failed", "pending", "reversed"]`, and exact column count match against header.
  - Invalid rows are **never silently dropped** and **never included in numeric calculations**: they are recorded in `dataQuality.quarantinedRows` with `{ lineNumber, reasons, raw }` and summarized by issue count.

### 5.3 Explicit Detection Rules (`src/engine/detectors.ts`)
Rule names decided by the user; default thresholds and formulas proposed below:

| Rule ID | Plain-English Meaning | Default Thresholds | False-Positive Guards |
| :--- | :--- | :--- | :--- |
| `DUPLICATE_TRANSACTION` | Repeated `event_id`, or same `(account_id, amount, currency)` within a short window | `duplicateWindowSeconds = 60` | Exact ID duplicates are grouped into one anomaly listing all duplicate lines; near-duplicates require same account, exact amount, and same currency within the window. |
| `ABNORMAL_TRANSACTION` | Transaction amount exceeds hard cap OR statistical upper bound (`median + k * 1.4826 * MAD`) | `abnormalHardCap = 10000`, `madMultiplier = 5`, `minSampleSize = 10` | Computed per currency; statistical check is skipped when a currency has `< minSampleSize` valid rows or `MAD === 0` (falls back to hard cap only) so small or uniform datasets don't explode with false positives. |
| `TOO_MANY_EVENTS` | Single account produces too many events in a rolling window | `maxEventsInWindow = 5`, `eventWindowMinutes = 10` | Overlapping sliding windows for the same account are merged into a single burst anomaly instead of emitting one alert per event. |
| `REPEATED_FAILURES` | Single account hits repeated `failed` transactions in a rolling window | `minFailuresInWindow = 3`, `failureWindowMinutes = 15` | Isolated single failures are ignored; overlapping bursts merge into one anomaly, and metadata notes whether a `completed` transaction followed within the window. |

- **Anomaly record shape:** Each anomaly includes `id` (`ANM-001`, ...), `fingerprint` (deterministic hash of rule + account + key rows/window), `rule`, `severity` (`low` | `medium` | `high`), `title`, `summary`, `measuredValue`, `thresholdValue`, `unit`, `accountId`, `rowNumbers` (1-based CSV lines), `eventIds`, `timestampStart`, `timestampEnd`, and `evidenceRows` (snapshot of up to 20 raw rows with line numbers for instant inspection).
- **Threshold re-runs:** Updating thresholds re-runs `src/engine/detectors.ts` against the run's stored raw CSV, updates `anomalies`, preserves existing operator triage entries whose `fingerprint` still matches, and marks the existing AI synthesis as `stale: true` (with a clear banner and one-click `Regenerate` button, so the narrative never silently contradicts updated anomaly numbers).

### 5.4 AI Synthesis, Verifier & Demo Mode (`src/engine/verifier.ts`, `src/server/synthesis.ts`)
- **Strict input boundary:** The LLM receives **only** structured JSON containing run summary stats, `dataQuality` counts/reasons, and the detected `anomalies` list (capped/summarized cleanly if huge)—never raw unvalidated CSV text, preventing both prompt injection from CSV fields and ungrounded counting.
- **Provider interface:**
  - `GeminiSynthesisProvider`: calls `@google/genai` (`gemini-2.5-flash` by default), `temperature: 0.2`, strict `responseMimeType: "application/json"` + `responseSchema`, 15-second timeout.
  - `DemoSynthesisProvider` (`src/engine/fallback.ts`): deterministic structured generator returning the exact same schema when `GEMINI_API_KEY` is absent, `DEMO_MODE=true`, or Gemini fails/fails verification.
- **Output schema:**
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
- **Deterministic post-verifier (`src/engine/verifier.ts`):** Runs on every synthesis output (Gemini, Demo, and Simulated Hallucination):
  1. **ID grounding:** Every `anomaly_id` referenced in `measured_facts` and `hypotheses` must exist in the run's detected anomalies; when `anomalies.length > 0`, every `measured_facts` entry must cite at least one valid `anomaly_id`.
  2. **Numeric grounding:** Every number/percentage/amount extracted from `measured_facts` must match a number in the run's computed allowlist (total/valid/quarantined row counts, anomaly totals & per-rule counts, each anomaly's `measuredValue` / `thresholdValue`, row numbers, and rounded variants).
  3. **Fact vs. hypothesis separation:** Rejects causal or speculative phrasing inside `measured_facts` (e.g., `"caused by"`, `"due to"`, `"because"`, `"fraud"`, `"attack"`, `"bug"`, `"likely"`, `"probably"`, `"suggests"`). Such interpretations belong strictly in `hypotheses`.
  4. **Data-quality honesty:** If `dataQuality.quarantinedCount > 0`, `data_limitations` must include at least one caveat acknowledging excluded/malformed rows.
- **Retry & automatic fallback:**
  - If Gemini returns invalid JSON or fails the post-verifier, retry **once** with the exact verifier error list appended to the prompt.
  - If the retry also fails (or the API times out / errors / hits rate limit), automatically fall back to `DemoSynthesisProvider` and store the full audit record (`provider`, `mode: 'gemini' | 'demo' | 'fallback'`, `attempts`, `verifierPassed`, `violationsCaught`, `fallbackReason`).
- **Simulate Hallucination control *(builder-review call: ephemeral & non-destructive)*:** A UI button calls a read-only server function that runs a deliberately flawed AI payload (invented `ANM-999`, fabricated count, causal claim inside `measured_facts`) through the real `verifier.ts` against the active run's anomalies, then returns the caught violations alongside the verified fallback output. It renders in a dismissible simulation banner/comparison inside `SynthesisPanel` without mutating the run's persisted `synthesis` in `data/runs/` or polluting exported reports.

### 5.5 Persistence, Human Triage & Export (`src/server/run-store.ts`, `src/engine/report.ts`)
- **Storage:** Each analysis run is persisted as `data/runs/<uuid>.json` (atomic write via temp file + rename; `data/runs/` gitignored).
- **Run lifecycle:**
  1. Upload CSV or load one of the 3 bundled samples → creates a saved run, runs deterministic ingestion + 4 rules, and runs initial AI synthesis (or Demo Mode).
  2. Select any past run from **Analysis History** (sidebar) to inspect, re-run thresholds, triage, or delete.
- **Triage actions:** On any anomaly (via Evidence Drawer or quick actions), the operator sets status (`unreviewed` | `confirmed` | `false_positive` | `investigate`) and an optional note. Changes persist immediately to the run JSON.
- **Live false-positive telemetry:** Derived deterministically from triage:
  - Overall False-Positive Rate = `false_positive / (confirmed + false_positive)` (displays `N/A` until at least one anomaly is triaged as confirmed or false positive).
  - Per-rule breakdown (Confirmed / False Positive / Investigate / Unreviewed) powers the Breakdown by Rule chart.
- **Export (`DownloadTrigger`):** Mantine 9.9's `DownloadTrigger` exports the active run client-side (zero extra download endpoint needed) in two formats:
  - **Markdown report (`.md`):** Human-readable incident summary containing run metadata, data-quality report, active thresholds, verified Measured Facts, Unverified Hypotheses, Data Limitations, anomaly table with CSV line numbers, and operator triage notes.
  - **Audited JSON (`.json`):** Full machine-readable run snapshot including verifier audit trail and triage decisions.

### 5.6 Bundled Synthetic Datasets (`samples/`)
Three deterministic, synthetic CSV datasets (zero real PII):
1. `clean_baseline.csv` (~80 rows): Normal multi-account payment traffic producing **0 anomalies** under default thresholds (proves low false-positive baseline).
2. `incident_burst.csv` (~120 rows): Realistic incident scenario containing clear, verifiable examples of all 4 rules (`DUPLICATE_TRANSACTION`, `ABNORMAL_TRANSACTION`, `TOO_MANY_EVENTS`, `REPEATED_FAILURES`).
3. `corrupted_feed.csv` (~60 rows): Mixes valid transactions and real anomalies with malformed timestamps, negative/non-numeric amounts, missing `account_id`, invalid statuses, and wrong column counts (proves data-quality quarantine and `data_limitations`).

### 5.7 Dashboard Layout & UX (Mantine 9)
- **`AppShell.Header`:** App title, active run name + source badge, AI mode pill (`Gemini Live` / `Demo Mode` / `Fallback Used`), and **Export Report** menu (Markdown / JSON via `DownloadTrigger`).
- **`AppShell.Navbar` (~280px, responsive collapse on mobile):**
  - **Upload CSV** (`@mantine/dropzone`, `.csv` only)
  - **Sample Datasets** (3 one-click buttons: Clean Baseline, Incident Burst, Corrupted Feed)
  - **Analysis History** (persisted runs list with timestamp, anomaly count badge, active highlight, delete action; label can easily be renamed to "Job History" if preferred)
  - **Rule Thresholds** (collapsible section with `NumberInput` controls for the 4 rules + `Re-run Rules` & `Reset Defaults` buttons)
- **`AppShell.Main`:**
  1. **Summary row (`SimpleGrid` + 4 `Stat` cards with `animate` & `loading`):** Rows Analyzed, Data Quality Issues, Anomalies Flagged, False-Positive Rate.
  2. **Charts row (`SimpleGrid` + 2 `@mantine/charts` charts):**
     - **Activity & Anomalies Over Time** (time-bucketed total transactions vs. anomalous events).
     - **Breakdown by Rule** (stacked counts of Confirmed / False Positive / Investigate / Unreviewed per rule).
  3. **Data Quality Panel:** Highlighted alert banner when quarantined rows > 0, expanding to show exact CSV line numbers, failure reasons, and raw row values.
  4. **AI Synthesis Panel:**
     - Verification status badge (`Verified` / `Demo Mode` / `Fallback Triggered`), stale indicator when thresholds changed, `Regenerate` button, and `Simulate Hallucination` button.
     - Two clearly separated sections: **Measured Facts (Verified)** with clickable `anomaly_id` badges, and **Unverified Hypotheses** (with `Suggested verification step`) + **Data Limitations**.
     - Expandable **Verification Audit** details (provider, attempts, any caught violations).
  5. **Anomalies Inspector (`mantine-datatable`):**
     - Filter bar: Rule multi-select, Severity filter, Triage status filter, search by `account_id` / `event_id` / `anomaly_id`.
     - Sortable table columns: ID, Rule, Severity, Account, Measured vs. Threshold, CSV Lines, Triage Status.
     - Clicking any row—or clicking an `anomaly_id` badge in the AI Synthesis Panel—opens the **Evidence Drawer** showing exact CSV line numbers, raw evidence rows, rule threshold breakdown, and triage status + operator note editor.

---

## 6. Verification & Testing Plan

All automated quality gates and pure-function unit tests run offline with zero API key or network dependency (no React/UI unit tests and no integration tests in v1; Playwright E2E tests are deferred to post-v1):
- `pnpm typecheck` (`tsc` with strict TS 5.9.3 config)
- `pnpm lint` (`eslint --max-warnings=0` with Sheriff, `eslint-plugin-zod`, `@limegrass/eslint-plugin-import-alias`, `@tanstack/eslint-plugin-router`)
- `pnpm format:check` (`prettier --check --experimental-cli` with `@prettier/plugin-oxc`)
- `pnpm test` (`vitest`, colocated `src/**/*.test.ts`), covering:
  - `src/engine/parseTransactionsCsv.test.ts`: valid parsing with exact 1-based line numbers, BOM/CRLF/quoted commas, header aliases, missing required headers, malformed timestamps/amounts/statuses, column-count mismatches, empty/oversized files.
  - `src/engine/detectAnomalies.test.ts`: each of the 4 rules independently, window merging, `clean_baseline.csv` yielding 0 anomalies, `incident_burst.csv` triggering all 4 rules, `corrupted_feed.csv` triggering quarantine + anomalies, `ABNORMAL_TRANSACTION` small-sample & zero-MAD guards.
  - `src/engine/computeAnomalyFingerprint.test.ts` & `src/engine/preserveTriageAcrossRerun.test.ts`: deterministic fingerprinting and triage preservation across threshold re-runs.
  - `src/engine/computeFalsePositiveRate.test.ts`, `src/engine/computeRuleBreakdown.test.ts`, `src/engine/computeTimelineBuckets.test.ts`: telemetry and chart-bucketing pure math.
  - `src/engine/verifySynthesis.test.ts`, `src/engine/generateDeterministicSynthesis.test.ts`, `src/engine/runHallucinationSimulation.test.ts`: grounded synthesis acceptance, invented `anomaly_id`, fabricated numbers, causal phrasing in `measured_facts`, missing `data_limitations`, zero-anomaly runs, and hallucination demo verification.
  - `src/engine/buildMarkdownReport.test.ts` & `src/engine/buildJsonReport.test.ts`: Markdown & JSON report formatting including triage notes and verifier audit metadata.
  - `src/server/getServerEnv.test.ts`, `src/server/runSynthesisPipeline.test.ts`, `src/server/createRunStore.test.ts`: env validation, retry/fallback control flow with fake provider callback, atomic run persistence, corrupted-file resilience, and path-traversal rejection.

---

## 7. Known Limitations & Production Monitoring (for README & Interview)

- **Residual failure modes the system can still exhibit:**
  1. Anomalies outside the 4 explicit rules (e.g., slow low-and-slow draining, geographic impossible travel) are not detected in v1.
  2. `hypotheses` are free-form LLM interpretations—while visually separated from `measured_facts`, an operator could still over-trust a plausible but wrong hypothesis if they skip `suggested_check`.
  3. Cross-currency amounts are not FX-normalized when applying the global `abnormalHardCap`.
  4. Local JSON files under `data/runs/` are single-node and not built for concurrent multi-operator writes.
- **How to detect and monitor these in production:**
  1. Track **per-rule precision / false-positive rate** over time from operator triage labels (alert when any rule's FP rate exceeds e.g. 20%).
  2. Log **verifier rejection rate**, **retry rate**, and **fallback rate** as structured telemetry to detect model/prompt regressions after LLM updates.
  3. Maintain a versioned **golden regression dataset** (labeled true anomalies + benign edge cases) run in CI whenever rules or prompts change.
  4. Replace `data/runs/` with Postgres/SQLite + audit log table and structured observability (latency, token usage, error codes) behind the existing repository interface.

---

## 8. Left to the Builder

- Standard Mantine color token picks for severity/status badges (keeping Mantine's default theme, palette, and spacing untouched).
- Automatic time-bucketing granularity (e.g., 5-min, 15-min, hourly, or daily buckets) for the **Activity & Anomalies Over Time** chart based on each CSV's timestamp span.
- Exact number-extraction regex and rounding tolerance helpers in `verifier.ts` (so long as unit tests cover integers, decimals, comma-formatted numbers, currency prefixes, and percentages).
- Exact synthetic rows inside the 3 bundled CSVs in `samples/` (so long as `clean_baseline.csv` yields 0 anomalies under defaults, `incident_burst.csv` triggers all 4 rules cleanly, and `corrupted_feed.csv` triggers both data-quality quarantine and anomalies).
- Exact TanStack Start v1.170 + Nitro + Vite 8 config wiring details needed for clean `pnpm dev`, `pnpm build`, and `pnpm start`.
