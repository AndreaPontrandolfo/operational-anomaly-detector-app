# Operational Anomaly Assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Trial #5 Operational Anomaly Assistant — a standalone TanStack Start SPA + Mantine 9 application backed by a deterministic CSV/rule/verifier engine (`src/engine/`) and Node server adapters (`src/server/`) with Gemini synthesis, automatic Demo Mode, local JSON persistence, human triage, and Markdown/JSON report export.

**Architecture:** Pure, framework-free TypeScript modules under `src/engine/` own CSV parsing (`csv-parse`), row-level quarantine, 4 explicit anomaly rules, deterministic anomaly fingerprinting, AI post-verification, deterministic fallback synthesis, hallucination simulation, and report formatting. Node-side adapters under `src/server/` own validated env loading, `@google/genai` structured JSON synthesis with retry/fallback, atomic JSON run persistence (`data/runs/<id>.json`), sample CSV loading, and thin Zod-validated TanStack Start `createServerFn` entrypoints consumed by the client-only Mantine 9 SPA (`src/components/`, `src/routes/`).

**Tech Stack:** `pnpm`, `typescript@5.9.3`, Vite 8 (`resolve.tsconfigPaths: true`), TanStack Start SPA mode (`tanstackStart({ spa: { enabled: true } })` + `nitro/vite`), React 19 + `@vitejs/plugin-react` (`compiler: true`) + `oxc-transform-react`, `react-error-boundary`, Mantine 9.9 (`@mantine/core`, `@mantine/hooks`, `@mantine/charts`, `@mantine/dropzone`, `mantine-datatable`, `recharts`, `clsx`, `@tabler/icons-react`), `csv-parse`, `zod`, `@google/genai`, `vitest`, ESLint 9 + `eslint-config-sheriff` + `@sherifforg/cli` + `eslint-plugin-zod` + `@limegrass/eslint-plugin-import-alias` + `@tanstack/eslint-plugin-router` + `jiti`, Prettier + `@prettier/plugin-oxc` + `prettier-plugin-packagejson`.

**Spec:** `docs/superpowers/specs/2026-12-05-anomaly-assistant-design.md`

## Global Constraints

- Single standalone package — no monorepo, no SSR, no `tsx`, no `concurrently`, no Hono, no `@hono/vite-*`, no Cloudflare/Wrangler, no Tailwind.
- **Module & testing convention:** Every function/component file exports **exactly 1 named function** (no default exports, except where a tool config like `vite.config.ts` / `eslint.config.ts` requires default export). Unit tests live **colocated** right beside the file they test (`src/**/<name>.test.ts`). Pure-function unit tests only in v1 — **zero React/UI unit tests** and **zero integration tests** (Playwright E2E deferred to post-v1).
- Package manager: `pnpm`; TypeScript pinned to `typescript@5.9.3` with strict standalone `tsconfig.json` (`strict`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `isolatedModules`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `noUncheckedSideEffectImports`, `module: "preserve"`, `moduleResolution: "bundler"`, `moduleDetection: "force"`, `target: "ESNext"`, `jsx: "react-jsx"`, `noEmit: true`, `incremental: true`, `tsBuildInfoFile: "node_modules/.cache/tsbuildinfo.json"`, `paths: { "@/*": ["./src/*"] }`).
- ESLint flat config (`eslint.config.ts` via `jiti`) using `eslint-config-sheriff` (`react: true`, `vitest: true`, `tsconfigRootDir: import.meta.dirname`), `eslint-plugin-zod` (`strict` + `stylistic`), `@limegrass/eslint-plugin-import-alias` (`@/*` with `relativeImportOverrides: [{ path: ".", depth: 0 }]`), and `@tanstack/eslint-plugin-router` (`flat/recommended`). Must pass `eslint --max-warnings=0`.
- Formatting via Prettier with `@prettier/plugin-oxc` and `prettier-plugin-packagejson` (`--experimental-cli --cache --cache-location=node_modules/.cache/.prettiercache .`).
- Language: English everywhere (UI copy, AI prompts/output, code, sample data, README).
- Mantine 9.9 default theme, palette, and spacing untouched (standard Mantine color tokens for badges only); `.layer.css` imports with `@layer mantine, mantine-datatable;` in `src/styles.css`; `react-error-boundary` (`AppErrorBoundary` + `RootRenderErrorFallback`) wrapping root `<Outlet />` and major dashboard sections.
- Exact rule IDs: `DUPLICATE_TRANSACTION`, `ABNORMAL_TRANSACTION`, `TOO_MANY_EVENTS`, `REPEATED_FAILURES`.
- Secrets & runtime files: `.env` and `data/runs/` gitignored; `GEMINI_API_KEY` never exposed to client code; `DEMO_MODE` supports `auto | true` (default `auto`); `GEMINI_MODEL` defaults to `gemini-2.5-flash`.
- Every quality gate (`pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`) must pass offline with zero API key or network access.

## Review Focus

1. **UTF-8 BOM, CRLF line endings, quoted commas, and trailing blank lines in CSV uploads** — real spreadsheet/bank CSV exports start with `\uFEFF` and use `\r\n`; parsing must strip BOM, preserve exact 1-based CSV `lineNumber` matching the file, and not miscount columns on quoted commas. *(Pinned in Task 2: `src/engine/parseTransactionsCsv.test.ts`)*
2. **Overlapping sliding windows and multi-rule triggers on the same account** — an account firing 8 failed events in 4 minutes must produce one merged `TOO_MANY_EVENTS` anomaly and one merged `REPEATED_FAILURES` anomaly (not one alert per sliding step), with stable fingerprints across minor threshold edits. *(Pinned in Task 3: `src/engine/detectAnomalies.test.ts`, `src/engine/preserveTriageAcrossRerun.test.ts`)*
3. **Formatted numbers, ID tokens, and ISO timestamps in AI `measured_facts`** — `verifySynthesis` must recognize formatted allowlisted numbers (`$15,200.00`, `15,200`, `60s`, percentages) and ignore digits inside `ANM-001` IDs, known account/event IDs, or ISO dates/timestamps, while still rejecting fabricated counts or amounts (`42`, `$99,999`). *(Pinned in Task 4: `src/engine/verifySynthesis.test.ts`)*
4. **Corrupted run JSON files and path-traversal run IDs in `data/runs/`** — a truncated/malformed file in `data/runs/` must not crash `listRuns`, and `getRun` / `deleteRun` must reject any non-UUID ID (e.g. `../package.json`) before touching disk. *(Pinned in Task 6: `src/server/createRunStore.test.ts`)*
5. **Zero-anomaly runs (`clean_baseline.csv`), `N/A` false-positive rate, and pure non-destructive hallucination simulation** — zero-anomaly runs must pass `verifySynthesis` without citing nonexistent `anomaly_ids`, `computeFalsePositiveRate` must return `null` (rendered as `N/A`, never `NaN%`), and `runHallucinationSimulation` must catch fabricated `ANM-999` + fabricated numbers purely without mutating input state. *(Pinned in Task 3: `src/engine/computeFalsePositiveRate.test.ts` and Task 4: `src/engine/verifySynthesis.test.ts`, `src/engine/runHallucinationSimulation.test.ts`)*

---

## File Structure Map

```text
.gitignore
.env.example
.prettierrc.json
.prettierignore
package.json
tsconfig.json
vite.config.ts
vitest.config.ts
eslint.config.ts
README.md
samples/
  clean_baseline.csv
  incident_burst.csv
  corrupted_feed.csv
src/
  styles.css
  router.tsx
  routes/
    __root.tsx
    index.tsx
  engine/
    schemas.ts
    CsvValidationError.ts
    parseTransactionsCsv.ts
    parseTransactionsCsv.test.ts
    computeAnomalyFingerprint.ts
    computeAnomalyFingerprint.test.ts
    preserveTriageAcrossRerun.ts
    preserveTriageAcrossRerun.test.ts
    detectAnomalies.ts
    detectAnomalies.test.ts
    computeFalsePositiveRate.ts
    computeFalsePositiveRate.test.ts
    computeRuleBreakdown.ts
    computeRuleBreakdown.test.ts
    computeTimelineBuckets.ts
    computeTimelineBuckets.test.ts
    verifySynthesis.ts
    verifySynthesis.test.ts
    generateDeterministicSynthesis.ts
    generateDeterministicSynthesis.test.ts
    runHallucinationSimulation.ts
    runHallucinationSimulation.test.ts
    buildMarkdownReport.ts
    buildMarkdownReport.test.ts
    buildJsonReport.ts
    buildJsonReport.test.ts
  server/
    getServerEnv.ts
    getServerEnv.test.ts
    sampleDatasets.ts
    loadSampleCsv.ts
    createRunStore.ts
    createRunStore.test.ts
    createGeminiSynthesisProvider.ts
    runSynthesisPipeline.ts
    runSynthesisPipeline.test.ts
    createAnomalyService.ts
    getDefaultAnomalyService.ts
    functions/
      getAppBootstrapFn.ts
      getRunFn.ts
      analyzeCsvFn.ts
      analyzeSampleFn.ts
      rerunThresholdsFn.ts
      updateTriageFn.ts
      regenerateSynthesisFn.ts
      simulateHallucinationFn.ts
      deleteRunFn.ts
  components/
    AppErrorBoundary.tsx
    RootRenderErrorFallback.tsx
    RootDocument.tsx
    AppLayout.tsx
    RunSidebar.tsx
    SummaryStats.tsx
    AnomalyCharts.tsx
    DataQualityPanel.tsx
    SynthesisPanel.tsx
    AnomaliesTable.tsx
    EvidenceDrawer.tsx
```

---

### Task 1: Project Scaffolding, Strict Tooling & TanStack Start SPA Shell

**Files:**
- Create: `.gitignore`, `.env.example`, `.prettierrc.json`, `.prettierignore`, `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.ts`
- Create: `src/styles.css`, `src/components/RootDocument.tsx`, `src/components/RootRenderErrorFallback.tsx`, `src/components/AppErrorBoundary.tsx`, `src/router.tsx`, `src/routes/__root.tsx`, `src/routes/index.tsx`

**Interfaces:**
- Consumes: none
- Produces:
  - Working pnpm scripts: `dev`, `build`, `start`, `typecheck`, `lint`, `lint:fix`, `sheriff`, `format:check`, `format:write`, `test`
  - `AppErrorBoundary({ children }: PropsWithChildren): ReactElement` in `src/components/AppErrorBoundary.tsx`
  - `RootRenderErrorFallback({ error }: FallbackProps): ReactElement` in `src/components/RootRenderErrorFallback.tsx`
  - `RootDocument({ children }: { children: ReactNode }): ReactElement` in `src/components/RootDocument.tsx`
  - `getRouter()` in `src/router.tsx`

- [ ] **Step 1: Create root config files (`.gitignore`, `.env.example`, `.prettierrc.json`, `.prettierignore`, `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.ts`)**

Pin these exact details:
- `.gitignore`: ignore `node_modules/`, `dist/`, `.output/`, `.tanstack/`, `.nitro/`, `data/runs/`, `.env`, `.env.*` (with `!.env.example`), `.DS_Store`, `coverage/`, `*.tsbuildinfo`.
- `.env.example`:
  ```env
  # Optional: leave empty to run in reproducible offline Demo Mode
  GEMINI_API_KEY=
  GEMINI_MODEL=gemini-2.5-flash
  # auto (uses Gemini if GEMINI_API_KEY is set, else Demo Mode) | true (forces Demo Mode)
  DEMO_MODE=auto
  ```
- `package.json` (`"type": "module"`, `"private": true`):
  - Scripts: `dev` (`vite dev`), `build` (`vite build`), `start` (`node .output/server/index.mjs`), `typecheck` (`tsc`), `lint` (`eslint --max-warnings=0`), `lint:fix` (`eslint --fix`), `sheriff` (`sheriff`), `format:check` (`prettier --check --experimental-cli --cache --cache-location=node_modules/.cache/.prettiercache .`), `format:write` (`prettier --write --experimental-cli --cache --cache-location=node_modules/.cache/.prettiercache .`), `test` (`vitest run --passWithNoTests`), `test:watch` (`vitest`).
  - Dependencies: `react` (`^19.2.3`), `react-dom` (`^19.2.3`), `react-error-boundary` (`^6.1.1`), `@tanstack/react-router` (`^1.170.0`), `@tanstack/react-start` (`^1.170.0`), `@mantine/core` (`^9.9.0`), `@mantine/hooks` (`^9.9.0`), `@mantine/charts` (`^9.9.0`), `@mantine/dropzone` (`^9.9.0`), `mantine-datatable` (`^9.8.5`), `recharts` (`^3.2.1`), `clsx` (`^2.1.1`), `@tabler/icons-react` (`^3.35.0`), `csv-parse` (`^7.0.3`), `zod` (`^4.6.7`), `@google/genai` (`^3.7.0`).
  - DevDependencies: `typescript` (`5.9.3` exact), `vite` (`^8.2.2`), `@vitejs/plugin-react` (`^6.1.1`), `oxc-transform-react` (`^0.149.0`), `nitro` (`3.0.261103-rc`), `vitest` (`^5.1.2`), `@types/node` (`^22.19.15`), `@types/react` (`~19.2.14`), `@types/react-dom` (`~19.2.3`), `eslint` (`^9.39.4`), `eslint-config-sheriff` (`31.4.0`), `@sherifforg/cli` (`^10.4.0`), `eslint-plugin-zod` (`^5.4.0`), `@limegrass/eslint-plugin-import-alias` (`^1.6.0`), `@tanstack/eslint-plugin-router` (`^1.161.6`), `jiti` (`^2.7.0`), `prettier` (`^3.7.4`), `@prettier/plugin-oxc` (`^0.1.3`), `prettier-plugin-packagejson` (`^2.5.21`).
  - `engines`: `node: ">=22.23.1"`, `pnpm: ">=12.11.2"`.
- `tsconfig.json`: exact options from Global Constraints; `include`: `["src", "vite.config.ts", "vitest.config.ts", "eslint.config.ts"]`; `exclude`: `["dist", ".output", "node_modules", "coverage"]`.
- `vite.config.ts`: `nitro()` (from `"nitro/vite"`), `tanstackStart({ spa: { enabled: true } })` (from `"@tanstack/react-start/plugin/vite"`), `react({ compiler: true })` (from `"@vitejs/plugin-react"`), `resolve: { tsconfigPaths: true }`.
- `vitest.config.ts`: `resolve: { tsconfigPaths: true }`, `test: { environment: "node", include: ["src/**/*.test.ts"] }`.
- `eslint.config.ts`: `sheriff({ react: true, lodash: false, remeda: false, next: false, astro: false, playwright: false, storybook: false, jest: false, vitest: true, tsconfigRootDir: import.meta.dirname })`, `eslintPluginZod.configs.strict`, `eslintPluginZod.configs.stylistic`, `...pluginRouter.configs["flat/recommended"]`, `@limegrass/import-alias/import-alias: [2, { relativeImportOverrides: [{ path: ".", depth: 0 }] }]`, plus `ignores: ["./src/routeTree.gen.ts", "dist/**", ".output/**", ".tanstack/**", ".nitro/**"]` and narrow override for `src/router.tsx` (`@typescript-eslint/explicit-module-boundary-types: "off"`).
- `.prettierrc.json`: `plugins: ["@prettier/plugin-oxc", "prettier-plugin-packagejson"]`.
- `.prettierignore`: `pnpm-lock.yaml`, `src/routeTree.gen.ts`, `.output/`, `dist/`, `.tanstack/`, `.nitro/`, `data/runs/`, `docs/`.

- [ ] **Step 2: Create minimal Mantine 9 + TanStack Start SPA shell & error boundary components**

Create (1 named export per file):
- `src/styles.css`: `@layer mantine, mantine-datatable;` + `:root { color-scheme: light; }` + `body { margin: 0; background: var(--mantine-color-gray-0); }`.
- `src/components/RootDocument.tsx`: `<html lang="en" {...mantineHtmlProps}>`, `<ColorSchemeScript />`, title `"Operational Anomaly Assistant"`, `<HeadContent />`, `<Scripts />`.
- `src/components/RootRenderErrorFallback.tsx`: Mantine `Container` + `Alert` (`color="red"`) displaying `getErrorMessage(error) ?? "Unknown error"` and a "Reload page" button.
- `src/components/AppErrorBoundary.tsx`: wraps `children` in `<ErrorBoundary FallbackComponent={RootRenderErrorFallback}>`.
- `src/router.tsx`: exports `getRouter()` creating the TanStack Router with `routeTree`, `scrollRestoration: true`, `notFoundMode: "root"`, and module augmentation `declare module "@tanstack/react-router"`.
- `src/routes/__root.tsx`: imports `@mantine/core/styles.layer.css`, `@mantine/charts/styles.layer.css`, `@mantine/dropzone/styles.layer.css`, `mantine-datatable/styles.layer.css`, `@/styles.css`; renders `<RootDocument><MantineProvider defaultColorScheme="light"><AppErrorBoundary><Outlet /></AppErrorBoundary></MantineProvider></RootDocument>`.
- `src/routes/index.tsx`: placeholder heading `"Operational Anomaly Assistant"` inside a Mantine `Container`.

- [ ] **Step 3: Install dependencies and verify all tooling gates**

Run: `pnpm install && pnpm build && pnpm typecheck && pnpm lint && pnpm format:check && pnpm test`
Expected: `routeTree.gen.ts` generated cleanly, Vite + Nitro SPA build succeeds (`.output/server/index.mjs`), 0 TypeScript errors, 0 ESLint warnings/errors, Prettier check passes, Vitest exits 0.

- [ ] **Step 4: Commit design doc, plan, and scaffolding**

```bash
git add .gitignore .env.example .prettierrc.json .prettierignore package.json pnpm-lock.yaml tsconfig.json vite.config.ts vitest.config.ts eslint.config.ts docs/ src/
git commit -m "chore: scaffold TanStack Start SPA, Mantine 9, and strict tooling"
```

---

### Task 2: Engine Schemas (`src/engine/schemas.ts`) & CSV Ingestion (`src/engine/parseTransactionsCsv.ts`)

**Files:**
- Create: `src/engine/schemas.ts`
- Create: `src/engine/CsvValidationError.ts`
- Create: `src/engine/parseTransactionsCsv.ts`
- Test: `src/engine/parseTransactionsCsv.test.ts`

**Interfaces:**
- Consumes: `csv-parse/sync`, `zod`
- Produces:
  - `src/engine/schemas.ts` (schemas, constants, and inferred types only — no functions):
    - `RuleIdSchema`, `type RuleId` (`"DUPLICATE_TRANSACTION" | "ABNORMAL_TRANSACTION" | "TOO_MANY_EVENTS" | "REPEATED_FAILURES"`)
    - `SeveritySchema`, `type Severity` (`"low" | "medium" | "high"`)
    - `TransactionStatusSchema`, `type TransactionStatus` (`"completed" | "failed" | "pending" | "reversed"`)
    - `TriageStatusSchema`, `type TriageStatus` (`"unreviewed" | "confirmed" | "false_positive" | "investigate"`)
    - `RuleThresholdsSchema`, `type RuleThresholds`, `DEFAULT_THRESHOLDS`:
      `{ duplicateWindowSeconds: 60, abnormalHardCap: 10_000, madMultiplier: 5, minSampleSize: 10, maxEventsInWindow: 5, eventWindowMinutes: 10, minFailuresInWindow: 3, failureWindowMinutes: 15 }`
    - `ParsedTransactionSchema`, `type ParsedTransaction` (`lineNumber`, `eventId`, `timestamp`, `timestampMs`, `accountId`, `type?`, `amount`, `currency`, `status`, `country?`, `raw`)
    - `QuarantinedRowSchema`, `type QuarantinedRow` (`lineNumber`, `reasons`, `raw`)
    - `DataQualityReportSchema`, `type DataQualityReport` (`totalRows`, `validRows`, `quarantinedCount`, `issueCountsByReason`, `quarantinedRows`, `detectedHeaders`, `mappedAliases`)
    - `EvidenceRowSchema`, `type EvidenceRow` (`lineNumber`, `eventId`, `timestamp`, `accountId`, `amount`, `currency`, `status`, `type?`, `country?`)
    - `AnomalySchema`, `type Anomaly` (`id`, `fingerprint`, `rule`, `severity`, `title`, `summary`, `measuredValue`, `thresholdValue`, `unit`, `accountId`, `rowNumbers`, `eventIds`, `timestampStart`, `timestampEnd`, `evidenceRows`, `metadata`)
    - `TriageEntrySchema`, `type TriageEntry` (`status`, `note`, `updatedAt`)
    - `MeasuredFactSchema`, `type MeasuredFact` (`statement`, `anomaly_ids`)
    - `HypothesisSchema`, `type Hypothesis` (`hypothesis`, `related_anomaly_ids`, `suggested_check`)
    - `SynthesisContentSchema`, `type SynthesisContent` (`measured_facts`, `hypotheses`, `data_limitations`)
    - `VerificationViolationCodeSchema`, `VerificationViolationSchema`, `type VerificationViolation` (`code: "UNKNOWN_ANOMALY_ID" | "MISSING_ANOMALY_CITATION" | "UNGROUNDED_NUMBER" | "CAUSAL_LANGUAGE_IN_FACT" | "MISSING_DATA_LIMITATION"`, `field`, `message`)
    - `SynthesisAuditSchema`, `type SynthesisAudit` (`provider`, `mode: "gemini" | "demo" | "fallback"`, `model?`, `attempts`, `verifierPassed`, `violationsCaught: VerificationViolation[]`, `fallbackReason?`, `generatedAt`)
    - `SynthesisRecordSchema`, `type SynthesisRecord` (`content`, `audit`, `stale`)
    - `HallucinationSimulationResultSchema`, `type HallucinationSimulationResult` (`simulatedPayload`, `caughtViolations: VerificationViolation[]`, `fallbackContent`, `fallbackVerified`)
    - `TimelineBucketSchema`, `type TimelineBucket` (`label`, `timestampIso`, `transactions`, `anomalousEvents`)
    - `RuleBreakdownItemSchema`, `type RuleBreakdownItem` (`rule`, `confirmed`, `falsePositive`, `investigate`, `unreviewed`, `total`)
    - `AnalysisRunSchema`, `type AnalysisRun` (`id`, `name`, `source: "upload" | "sample"`, `sampleId?`, `createdAt`, `updatedAt`, `rawCsv`, `thresholds`, `dataQuality`, `anomalies`, `timelineBuckets: TimelineBucket[]`, `triage: Record<string, TriageEntry>`, `synthesis`)
    - `RunSummarySchema`, `type RunSummary` (`id`, `name`, `source`, `createdAt`, `updatedAt`, `totalRows`, `quarantinedCount`, `anomalyCount`, `aiMode`, `falsePositiveRate`)
    - `CSV_LIMITS = { maxBytes: 5 * 1024 * 1024, maxRows: 20_000 } as const`
  - `src/engine/CsvValidationError.ts`:
    - `export class CsvValidationError extends Error` with `readonly code: "EMPTY_FILE" | "FILE_TOO_LARGE" | "TOO_MANY_ROWS" | "MISSING_HEADERS" | "PARSE_ERROR"` and `readonly missingHeaders: string[]`
  - `src/engine/parseTransactionsCsv.ts` (1 named function export):
    - `export const parseTransactionsCsv = (csvText: string): { transactions: ParsedTransaction[]; dataQuality: DataQualityReport } => ...`

- [ ] **Step 1: Write failing unit test in `src/engine/parseTransactionsCsv.test.ts`**

Cover these exact test cases and assertions:
1. `parses valid rows with exact 1-based CSV line numbers`: header on line 1, rows on lines 2 and 3 → `transactions.length === 2`, `lineNumber === 2` and `3`, `currency` uppercased (`"eur"` → `"EUR"`), `dataQuality.quarantinedCount === 0`.
2. `normalizes header whitespace, casing, and aliases`: `TX_ID, Created_At, customer_id, event_type, Amount, Currency, Status, Country` maps to canonical names and records `mappedAliases`.
3. `strips UTF-8 BOM, handles CRLF line endings, quoted commas, and trailing blank lines` *(Review Focus #1)*: input starts with `\uFEFFevent_id,timestamp,...\r\n`, includes a quoted `type` field containing a comma (`"card,online"`), includes a blank line between rows and at EOF → parses cleanly with exact 1-based CSV line numbers matching physical lines in the file.
4. `rejects empty file and missing required headers with CsvValidationError`: empty string → `code === "EMPTY_FILE"`; CSV missing `currency` and `status` → `code === "MISSING_HEADERS"` and `missingHeaders` contains `["currency", "status"]`; CSV omitting optional `type` and `country` succeeds.
5. `quarantines malformed rows without dropping or corrupting valid rows`: tests invalid ISO timestamp, missing `account_id`, negative amount (`-5`), `NaN` amount (`"abc"`), invalid currency (`"US"`), unknown status (`"refunded"`), and column-count mismatch (extra/missing column) → valid rows preserved, each invalid row in `dataQuality.quarantinedRows` with exact `lineNumber` and non-empty `reasons`, `issueCountsByReason` populated.
6. `rejects oversized CSV exceeding maxBytes or maxRows`: string > 5 MB → `code === "FILE_TOO_LARGE"`; > 20,000 rows → `code === "TOO_MANY_ROWS"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test src/engine/parseTransactionsCsv.test.ts`
Expected: FAIL because `src/engine/parseTransactionsCsv.ts` does not exist yet.

- [ ] **Step 3: Implement `src/engine/schemas.ts`, `src/engine/CsvValidationError.ts`, and `src/engine/parseTransactionsCsv.ts`**

- Comply with `eslint-plugin-zod` (`strict` + `stylistic`), `exactOptionalPropertyTypes: true`, and `erasableSyntaxOnly: true` (note: with `erasableSyntaxOnly`, avoid TypeScript parameter properties in class constructors—declare class fields explicitly and assign in `constructor`).
- Check byte size (`new TextEncoder().encode(csvText).byteLength > CSV_LIMITS.maxBytes`) and empty trimmed text before parsing.
- Use `parse` from `"csv-parse/sync"` with `{ bom: true, info: true, relax_column_count: true, trim: true, skip_empty_lines: true }` on raw rows (`columns: false`), reading row 0 as headers and validating each subsequent row array's length against `headers.length` while using `info.lines` as exact 1-based CSV `lineNumber`.
- Validate ISO-8601 timestamps strictly (must match ISO date-time format and `Number.isFinite(Date.parse(ts))`), `amount` strictly parsed as finite number `>= 0` (reject empty string `""`), `currency` as `/^[A-Z]{3}$/` after `.trim().toUpperCase()`, `status` in `["completed", "failed", "pending", "reversed"]`.

- [ ] **Step 4: Run tests and quality checks**

Run: `pnpm test src/engine/parseTransactionsCsv.test.ts && pnpm typecheck && pnpm lint && pnpm format:check`
Expected: All tests PASS, 0 typecheck/lint/format errors.

- [ ] **Step 5: Commit**

```bash
git add src/engine/schemas.ts src/engine/CsvValidationError.ts src/engine/parseTransactionsCsv.ts src/engine/parseTransactionsCsv.test.ts
git commit -m "feat(engine): add core Zod schemas and CSV ingestion with quarantine"
```

---

### Task 3: Detection Rules, Fingerprinting, Telemetry Helpers & Sample CSVs

**Files:**
- Create: `src/engine/computeAnomalyFingerprint.ts` + `src/engine/computeAnomalyFingerprint.test.ts`
- Create: `src/engine/preserveTriageAcrossRerun.ts` + `src/engine/preserveTriageAcrossRerun.test.ts`
- Create: `src/engine/detectAnomalies.ts` + `src/engine/detectAnomalies.test.ts`
- Create: `src/engine/computeFalsePositiveRate.ts` + `src/engine/computeFalsePositiveRate.test.ts`
- Create: `src/engine/computeRuleBreakdown.ts` + `src/engine/computeRuleBreakdown.test.ts`
- Create: `src/engine/computeTimelineBuckets.ts` + `src/engine/computeTimelineBuckets.test.ts`
- Create: `samples/clean_baseline.csv`, `samples/incident_burst.csv`, `samples/corrupted_feed.csv`

**Interfaces:**
- Consumes: `src/engine/schemas.ts`, `src/engine/parseTransactionsCsv.ts` (in tests)
- Produces (1 named function export per file):
  - `export const computeAnomalyFingerprint = (input: { rule: RuleId; accountId: string; primaryKey: string }): string`
  - `export const preserveTriageAcrossRerun = (previousTriage: Record<string, TriageEntry>, previousAnomalies: readonly Anomaly[], nextAnomalies: readonly Anomaly[]): Record<string, TriageEntry>`
  - `export const detectAnomalies = (transactions: readonly ParsedTransaction[], thresholds?: RuleThresholds): Anomaly[]`
  - `export const computeFalsePositiveRate = (triage: Record<string, TriageEntry>, anomalies: readonly Anomaly[]): number | null`
  - `export const computeRuleBreakdown = (anomalies: readonly Anomaly[], triage: Record<string, TriageEntry>): RuleBreakdownItem[]`
  - `export const computeTimelineBuckets = (transactions: readonly ParsedTransaction[], anomalies: readonly Anomaly[]): TimelineBucket[]`

- [ ] **Step 1: Write failing colocated unit tests**

1. `src/engine/computeAnomalyFingerprint.test.ts`: same `(rule, accountId, primaryKey)` yields identical deterministic hex hash; changing any field yields a different hash.
2. `src/engine/preserveTriageAcrossRerun.test.ts` *(Review Focus #2)*: when `ANM-001` disappears and `ANM-002` shifts to `ANM-001` keeping the same fingerprint, new `ANM-001` retains `false_positive` + operator note while disappeared anomalies are dropped.
3. `src/engine/detectAnomalies.test.ts`:
   - `DUPLICATE_TRANSACTION`: groups 3 identical `event_id` rows into 1 anomaly listing all 3 `rowNumbers`; flags near-duplicates with same `(accountId, amount, currency)` 30s apart under default 60s window, ignores 90s apart.
   - `ABNORMAL_TRANSACTION`: flags EUR amount exceeding `median + 5 * 1.4826 * MAD` when `>= 10` EUR rows exist; skips MAD check when `< 10` rows (hard cap still applies); skips MAD check when `MAD === 0` (hard cap still applies).
   - `TOO_MANY_EVENTS` *(Review Focus #2)*: single account firing 8 events in 4 minutes under `maxEventsInWindow=5, eventWindowMinutes=10` → exactly 1 merged anomaly with `measuredValue === 8` and all 8 `rowNumbers`.
   - `REPEATED_FAILURES` *(Review Focus #2)*: ignores isolated failures; merges 8 failed events in 4 minutes into 1 anomaly (alongside 1 `TOO_MANY_EVENTS` anomaly) and sets `metadata.followedByCompletion === true` when a `completed` transaction follows within the window.
   - Bundled sample CSV verification: `samples/clean_baseline.csv` (`validRows >= 70`, `quarantinedCount === 0`, `0` anomalies), `samples/incident_burst.csv` (`quarantinedCount === 0`, triggers all 4 `RuleId`s), `samples/corrupted_feed.csv` (`quarantinedCount >= 5` and `>= 2` anomalies).
4. `src/engine/computeFalsePositiveRate.test.ts` *(Review Focus #5)*: returns `null` when untriaged or `investigate`-only; returns `0.25` for 3 `confirmed` + 1 `false_positive`; ignores orphaned triage entries not in `anomalies`.
5. `src/engine/computeRuleBreakdown.test.ts`: returns entries for all 4 `RuleId`s with exact counts per triage status (`confirmed`, `falsePositive`, `investigate`, `unreviewed`, `total`).
6. `src/engine/computeTimelineBuckets.test.ts`: buckets transactions and unique anomalous CSV rows cleanly across short (`<= 2h`) and multi-day spans, returning `[]` for empty input.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test src/engine/computeAnomalyFingerprint.test.ts src/engine/preserveTriageAcrossRerun.test.ts src/engine/detectAnomalies.test.ts src/engine/computeFalsePositiveRate.test.ts src/engine/computeRuleBreakdown.test.ts src/engine/computeTimelineBuckets.test.ts`
Expected: FAIL because modules and sample CSVs do not exist yet.

- [ ] **Step 3: Implement the 6 pure engine modules and create the 3 synthetic CSVs in `samples/`**

Key algorithmic choices pinned here:
- `computeAnomalyFingerprint`: pure deterministic dual 32-bit FNV-1a hex string over `${rule}|${accountId}|${primaryKey}` (zero Node crypto imports so engine stays browser/Node portable). Primary keys: exact ID duplicate `id:${eventId}`, near-duplicate `near:${currency}:${amount}:${firstRowNumber}`, abnormal amount `row:${lineNumber}:${eventId}`, burst rules `burst:${firstTimestampIso}`.
- `detectAnomalies`: merge overlapping qualifying sliding windows `[a..b]` and `[c..d]` where `c <= b` into a single burst anomaly; per-currency median & `MAD = median(|x_i - median|)` with `minSampleSize` & `MAD > 0` guard; sort anomalies by severity (`high` > `medium` > `low`), `timestampStart`, `rule`, `accountId`, `rowNumbers[0]`; assign sequential IDs `ANM-001`, ...; cap `evidenceRows` to first 20 rows.
- `computeTimelineBuckets`: select bucket width by timestamp span (`<= 2h` → 5 min, `<= 12h` → 15 min, `<= 72h` → 1 hour, else 1 day).
- `samples/*.csv`: synthetic payment rows with zero real PII (`ACC-1001`..`ACC-1015`, `USD`/`EUR`): `clean_baseline.csv` (~80 rows, 0 anomalies), `incident_burst.csv` (~120 rows, all 4 rules), `corrupted_feed.csv` (~60 rows, quarantined malformed rows + real anomalies).

- [ ] **Step 4: Run tests and quality checks**

Run: `pnpm test && pnpm typecheck && pnpm lint && pnpm format:check`
Expected: All unit tests PASS, 0 typecheck/lint/format errors.

- [ ] **Step 5: Commit**

```bash
git add src/engine/ samples/
git commit -m "feat(engine): add anomaly detectors, fingerprinting, telemetry helpers, and sample CSVs"
```

---

### Task 4: Deterministic Post-Verifier, Fallback Generator & Hallucination Simulation

**Files:**
- Create: `src/engine/verifySynthesis.ts` + `src/engine/verifySynthesis.test.ts`
- Create: `src/engine/generateDeterministicSynthesis.ts` + `src/engine/generateDeterministicSynthesis.test.ts`
- Create: `src/engine/runHallucinationSimulation.ts` + `src/engine/runHallucinationSimulation.test.ts`

**Interfaces:**
- Consumes: `src/engine/schemas.ts`
- Produces (1 named function export per file, plus exported interfaces):
  - `export interface SynthesisContext { runName: string; dataQuality: DataQualityReport; anomalies: readonly Anomaly[]; thresholds: RuleThresholds }`
  - `export interface VerificationResult { passed: boolean; violations: VerificationViolation[] }`
  - `export const verifySynthesis = (content: SynthesisContent, context: SynthesisContext): VerificationResult` in `src/engine/verifySynthesis.ts`
  - `export const generateDeterministicSynthesis = (context: SynthesisContext): SynthesisContent` in `src/engine/generateDeterministicSynthesis.ts`
  - `export const runHallucinationSimulation = (context: SynthesisContext): HallucinationSimulationResult` in `src/engine/runHallucinationSimulation.ts`

- [ ] **Step 1: Write failing colocated unit tests**

1. `src/engine/verifySynthesis.test.ts`:
   - Rejects unknown `ANM-999` in `measured_facts` and `hypotheses` (`UNKNOWN_ANOMALY_ID`).
   - Requires non-empty `anomaly_ids` on every `measured_facts` item when `anomalies.length > 0`, and allows `anomaly_ids: []` when `anomalies.length === 0` *(Review Focus #5)*.
   - Handles formatted numbers, currency prefixes, commas, percentages, `ANM-001`, account/event IDs (`ACC-1004`, `EVT-2041`), and ISO timestamps without false positives while rejecting fabricated `$99,999` or `47` *(Review Focus #3)*.
   - Rejects causal/speculative phrasing (`"caused by"`, `"due to"`, `"because"`, `"fraud"`, `"attack"`, `"bug"`, `"likely"`, `"probably"`, `"suggests"`) inside `measured_facts` (`CAUSAL_LANGUAGE_IN_FACT`) while allowing it inside `hypotheses`.
   - Requires at least one caveat in `data_limitations` when `dataQuality.quarantinedCount > 0` (`MISSING_DATA_LIMITATION`).
2. `src/engine/generateDeterministicSynthesis.test.ts`:
   - Output produced on all 3 sample CSVs (`clean_baseline.csv`, `incident_burst.csv`, `corrupted_feed.csv`) passes `verifySynthesis` with `violations.length === 0` *(Review Focus #5)*.
3. `src/engine/runHallucinationSimulation.test.ts` *(Review Focus #5)*:
   - Catches `UNKNOWN_ANOMALY_ID`, `UNGROUNDED_NUMBER`, and `CAUSAL_LANGUAGE_IN_FACT` on both incident and zero-anomaly contexts, returns `fallbackVerified === true`, and leaves input `context` completely unmutated.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test src/engine/verifySynthesis.test.ts src/engine/generateDeterministicSynthesis.test.ts src/engine/runHallucinationSimulation.test.ts`
Expected: FAIL because modules do not exist yet.

- [ ] **Step 3: Implement `verifySynthesis.ts`, `generateDeterministicSynthesis.ts`, and `runHallucinationSimulation.ts`**

Key details pinned here:
- **Numeric allowlist in `verifySynthesis.ts`:** Build `Set<number>` from `totalRows`, `validRows`, `quarantinedCount`, every count in `issueCountsByReason`, `anomalies.length`, counts per `RuleId` and per `Severity`, all numeric values in `thresholds`, and for every anomaly: `measuredValue`, `thresholdValue`, `rowNumbers`, `eventIds.length`, `evidenceRows.length`, plus `0` and percentage variants `(count / total) * 100` rounded to 0, 1, and 2 decimals.
- **Number extraction in `measured_facts`:** Strip `/\bANM-\d+\b/gi`, ISO timestamps/dates, and escaped literal `accountId` / `eventId` tokens from `context.anomalies` before extracting numbers (`/(?<![A-Za-z0-9_])[$€£]?\d{1,3}(?:,\d{3})*(?:\.\d+)?%?(?![A-Za-z0-9_])/g` and plain `\d+(?:\.\d+)?`). Compare parsed float against allowlist within tolerance `0.01`.
- **Causal/speculative regex (case-insensitive word boundaries):** `caused by`, `due to`, `because`, `fraud`, `fraudulent`, `attack`, `compromised`, `bug`, `outage`, `likely`, `probably`, `possibly`, `suggests`, `indicates`, `implies`, `appears to be`.
- **Deterministic fallback (`generateDeterministicSynthesis.ts`):** Produces grounded `measured_facts` citing real `anomaly_ids` and exact computed numbers, actionable `hypotheses` with `suggested_check`, and `data_limitations` explicitly reporting `quarantinedCount`.
- **Hallucination simulation (`runHallucinationSimulation.ts`):** Builds a flawed payload (invented `ANM-999` + fabricated count `947`, causal claim `"likely caused by a fraudulent attack"` in `measured_facts`, empty `data_limitations` when rows are quarantined), runs `verifySynthesis`, and pairs caught violations with verified `generateDeterministicSynthesis(context)`.

- [ ] **Step 4: Run tests and quality checks**

Run: `pnpm test && pnpm typecheck && pnpm lint && pnpm format:check`
Expected: All unit tests PASS, 0 typecheck/lint/format errors.

- [ ] **Step 5: Commit**

```bash
git add src/engine/verifySynthesis.ts src/engine/verifySynthesis.test.ts src/engine/generateDeterministicSynthesis.ts src/engine/generateDeterministicSynthesis.test.ts src/engine/runHallucinationSimulation.ts src/engine/runHallucinationSimulation.test.ts
git commit -m "feat(engine): add deterministic verifier, fallback synthesis, and hallucination simulation"
```

---

### Task 5: Audited Report Builders (`buildMarkdownReport.ts` & `buildJsonReport.ts`)

**Files:**
- Create: `src/engine/buildMarkdownReport.ts` + `src/engine/buildMarkdownReport.test.ts`
- Create: `src/engine/buildJsonReport.ts` + `src/engine/buildJsonReport.test.ts`

**Interfaces:**
- Consumes: `src/engine/schemas.ts`, `src/engine/computeFalsePositiveRate.ts`
- Produces (1 named function export per file):
  - `export const buildMarkdownReport = (run: AnalysisRun): string`
  - `export const buildJsonReport = (run: AnalysisRun): string`

- [ ] **Step 1: Write failing colocated unit tests**

1. `src/engine/buildMarkdownReport.test.ts`: asserts output contains run name, AI mode, active thresholds, data quality summary, separate `## Measured Facts (Verified)` and `## Unverified Hypotheses` headings, `## Data Limitations`, anomaly table with `ANM-001` and exact CSV line numbers, operator triage status + note, and verifier audit summary.
2. `src/engine/buildJsonReport.test.ts`: parses output with `JSON.parse`, verifies `id`, `name`, `falsePositiveRate`, `dataQuality`, `anomalies`, `triage`, `synthesis.audit`, and verifies `rawCsv` is omitted from the exported JSON snapshot.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test src/engine/buildMarkdownReport.test.ts src/engine/buildJsonReport.test.ts`
Expected: FAIL because modules do not exist yet.

- [ ] **Step 3: Implement `src/engine/buildMarkdownReport.ts` and `src/engine/buildJsonReport.ts`**

Escape Markdown pipe characters in table cells and format `falsePositiveRate === null` as `N/A`.

- [ ] **Step 4: Run tests and quality checks**

Run: `pnpm test && pnpm typecheck && pnpm lint && pnpm format:check`
Expected: PASS, 0 typecheck/lint/format errors.

- [ ] **Step 5: Commit**

```bash
git add src/engine/buildMarkdownReport.ts src/engine/buildMarkdownReport.test.ts src/engine/buildJsonReport.ts src/engine/buildJsonReport.test.ts
git commit -m "feat(engine): add audited Markdown and JSON report builders"
```

---

### Task 6: Server Adapters — Env, Samples, Atomic Run Store, Gemini Provider & Synthesis Pipeline

**Files:**
- Create: `src/server/getServerEnv.ts` + `src/server/getServerEnv.test.ts`
- Create: `src/server/sampleDatasets.ts`
- Create: `src/server/loadSampleCsv.ts`
- Create: `src/server/createRunStore.ts` + `src/server/createRunStore.test.ts`
- Create: `src/server/createGeminiSynthesisProvider.ts`
- Create: `src/server/runSynthesisPipeline.ts` + `src/server/runSynthesisPipeline.test.ts`

**Interfaces:**
- Consumes: `src/engine/schemas.ts`, `src/engine/verifySynthesis.ts`, `src/engine/generateDeterministicSynthesis.ts`, `src/engine/computeFalsePositiveRate.ts`, `@google/genai`
- Produces (1 named function export per file, plus types/constants):
  - `src/server/getServerEnv.ts`: `export interface ServerEnv { geminiApiKey: string | undefined; geminiModel: string; demoMode: "auto" | "true"; isGeminiConfigured: boolean }`, `export const getServerEnv = (rawEnv?: NodeJS.ProcessEnv): ServerEnv`
  - `src/server/sampleDatasets.ts`: `export interface SampleDatasetMeta { id: "clean_baseline" | "incident_burst" | "corrupted_feed"; label: string; description: string; fileName: string }`, `export const SAMPLE_DATASETS: readonly SampleDatasetMeta[]`
  - `src/server/loadSampleCsv.ts`: `export const loadSampleCsv = async (sampleId: SampleDatasetMeta["id"]): Promise<{ fileName: string; csvText: string }>`
  - `src/server/createRunStore.ts`: `export interface RunStore { listRuns(): Promise<RunSummary[]>; getRun(id: string): Promise<AnalysisRun | null>; saveRun(run: AnalysisRun): Promise<void>; deleteRun(id: string): Promise<boolean> }`, `export const createRunStore = (baseDir?: string): RunStore`
  - `src/server/createGeminiSynthesisProvider.ts`: `export interface SynthesisProvider { readonly name: string; readonly model?: string; generate(context: SynthesisContext, retryErrors?: readonly VerificationViolation[]): Promise<SynthesisContent> }`, `export const createGeminiSynthesisProvider = (config: { apiKey: string; model: string; timeoutMs?: number }): SynthesisProvider`
  - `src/server/runSynthesisPipeline.ts`: `export const runSynthesisPipeline = async (options: { context: SynthesisContext; provider: SynthesisProvider | null; forceDemo: boolean }): Promise<SynthesisRecord>`

- [ ] **Step 1: Write failing colocated unit tests**

1. `src/server/getServerEnv.test.ts`: defaults (`geminiModel: "gemini-2.5-flash"`, `demoMode: "auto"`, `isGeminiConfigured: false` when key empty/whitespace); parses valid `DEMO_MODE=true`; treats empty `GEMINI_API_KEY` as unset.
2. `src/server/createRunStore.test.ts` (temp dir via `fs.mkdtemp`, cleaned up in `afterEach`):
   - `saveRun`, `getRun`, `listRuns` (sorted newest `updatedAt` first), `deleteRun` round-trip.
   - Skips corrupted JSON file in `data/runs/` without crashing `listRuns` *(Review Focus #4)*.
   - Rejects invalid or path-traversal IDs (`"../package.json"`, `"../../etc/passwd"`) before touching disk *(Review Focus #4)*.
3. `src/server/runSynthesisPipeline.test.ts` (pure fake provider callback, zero network/disk):
   - Demo Mode when `forceDemo: true` or `provider: null` (`mode: "demo"`, `attempts: 1`, `verifierPassed: true`).
   - Accepts valid provider output on attempt 1 (`mode: "gemini"`, `attempts: 1`).
   - Retries once with exact `VerificationViolation[]` when attempt 1 fails verification and succeeds on attempt 2 (`mode: "gemini"`, `attempts: 2`, `violationsCaught` populated from attempt 1).
   - Falls back to deterministic synthesis when attempt 2 also fails (`mode: "fallback"`, `attempts: 2`, `verifierPassed: true`, `fallbackReason` set).
   - Falls back cleanly when provider throws timeout/network error (`mode: "fallback"`, `fallbackReason` contains error message, `verifierPassed: true`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test src/server/getServerEnv.test.ts src/server/createRunStore.test.ts src/server/runSynthesisPipeline.test.ts`
Expected: FAIL because server modules do not exist yet.

- [ ] **Step 3: Implement the 6 server adapter files**

Key details pinned here:
- `createRunStore.ts`: validate every `id` with `z.uuid()` before building `path.join(baseDir, `${id}.json`)`; write atomically via `${targetPath}.${crypto.randomUUID()}.tmp` + `fs.rename`; create `baseDir` lazily (`{ recursive: true }`).
- `createGeminiSynthesisProvider.ts`: call `new GoogleGenAI({ apiKey }).models.generateContent({ model, contents, config: { temperature: 0.2, responseMimeType: "application/json", responseSchema, abortSignal: AbortSignal.timeout(timeoutMs ?? 15_000) } })`; send ONLY structured JSON of `{ runName, dataQuality: { totalRows, validRows, quarantinedCount, issueCountsByReason }, thresholds, anomalies }` (capped to top 50 anomalies with totals preserved) — NEVER `rawCsv`; validate parsed JSON with `SynthesisContentSchema.parse`.
- `runSynthesisPipeline.ts`: orchestrate demo → provider attempt 1 → `verifySynthesis` → 1 retry with exact violations → automatic fallback to `generateDeterministicSynthesis` + full `SynthesisAudit`.

- [ ] **Step 4: Run tests and quality checks**

Run: `pnpm test && pnpm typecheck && pnpm lint && pnpm format:check`
Expected: All unit tests PASS, 0 typecheck/lint/format errors.

- [ ] **Step 5: Commit**

```bash
git add src/server/
git commit -m "feat(server): add env config, sample loader, atomic run store, Gemini adapter, and synthesis pipeline"
```

---

### Task 7: Application Service & TanStack Start Server Functions (`src/server/functions/*`)

**Files:**
- Create: `src/server/createAnomalyService.ts`
- Create: `src/server/getDefaultAnomalyService.ts`
- Create: `src/server/functions/getAppBootstrapFn.ts`
- Create: `src/server/functions/getRunFn.ts`
- Create: `src/server/functions/analyzeCsvFn.ts`
- Create: `src/server/functions/analyzeSampleFn.ts`
- Create: `src/server/functions/rerunThresholdsFn.ts`
- Create: `src/server/functions/updateTriageFn.ts`
- Create: `src/server/functions/regenerateSynthesisFn.ts`
- Create: `src/server/functions/simulateHallucinationFn.ts`
- Create: `src/server/functions/deleteRunFn.ts`

**Interfaces:**
- Consumes: `src/engine/*`, `src/server/*`
- Produces (1 named function export per file):
  - `export interface AppBootstrap { aiConfig: { mode: "gemini" | "demo"; model: string; hasApiKey: boolean }; samples: readonly SampleDatasetMeta[]; runs: RunSummary[]; activeRun: AnalysisRun | null }`
  - `createAnomalyService(deps: { store: RunStore; env: ServerEnv; provider: SynthesisProvider | null })` returning methods: `getBootstrap`, `getRun`, `analyzeCsv`, `analyzeSample`, `rerunThresholds`, `updateTriage`, `regenerateSynthesis`, `simulateHallucination`, `deleteRun`.
  - `getDefaultAnomalyService()`: lazy singleton wired to `createRunStore()`, `getServerEnv()`, and `createGeminiSynthesisProvider` (when `env.isGeminiConfigured && env.demoMode !== "true"`).
  - 9 thin Zod-validated TanStack Start `createServerFn` files under `src/server/functions/` (1 named export per file):
    - `getAppBootstrapFn` (`GET`)
    - `getRunFn` (`GET`, input `{ runId: z.uuid() }`)
    - `analyzeCsvFn` (`POST`, input `{ fileName, csvText }`)
    - `analyzeSampleFn` (`POST`, input `{ sampleId }`)
    - `rerunThresholdsFn` (`POST`, input `{ runId, thresholds }`)
    - `updateTriageFn` (`POST`, input `{ runId, anomalyId, status, note }`)
    - `regenerateSynthesisFn` (`POST`, input `{ runId }`)
    - `simulateHallucinationFn` (`POST`, input `{ runId }`)
    - `deleteRunFn` (`POST`, input `{ runId }`)

- [ ] **Step 1: Implement `createAnomalyService.ts` and `getDefaultAnomalyService.ts`**

Pin these exact behaviors in `createAnomalyService`:
- `analyzeCsv`: parses CSV (`parseTransactionsCsv`), runs `detectAnomalies`, computes `timelineBuckets: computeTimelineBuckets(transactions, anomalies)`, runs `runSynthesisPipeline`, persists `AnalysisRun` with `crypto.randomUUID()`, returns run.
- `rerunThresholds`: re-parses `run.rawCsv`, re-runs `detectAnomalies(transactions, thresholds)`, recomputes `timelineBuckets`, preserves matching triage via `preserveTriageAcrossRerun`, marks `synthesis: { ...run.synthesis, stale: true }`, saves, returns updated run.
- `updateTriage`: validates `anomalyId` exists in `run.anomalies`, saves updated `triage[anomalyId] = { status, note, updatedAt }`, returns updated run.
- `regenerateSynthesis`: runs `runSynthesisPipeline`, sets `stale: false`, saves, returns updated run.
- `simulateHallucination`: read-only — runs `runHallucinationSimulation` against the active run and returns the result **without** writing to `store`.

- [ ] **Step 2: Implement the 9 server function files under `src/server/functions/`**

Each file exports a single `createServerFn` validated with Zod (`.inputValidator(...)`) delegating directly to `getDefaultAnomalyService()`.

- [ ] **Step 3: Verify typecheck, lint, formatting, unit tests, and build**

Run: `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build`
Expected: All checks and build PASS with 0 errors/warnings.

- [ ] **Step 4: Commit**

```bash
git add src/server/createAnomalyService.ts src/server/getDefaultAnomalyService.ts src/server/functions/
git commit -m "feat(server): add anomaly service and TanStack Start server functions"
```

---

### Task 8: Mantine 9 Dashboard UI Components & Workspace (`src/components/*`, `src/routes/index.tsx`)

**Files:**
- Create: `src/components/AppLayout.tsx`
- Create: `src/components/RunSidebar.tsx`
- Create: `src/components/SummaryStats.tsx`
- Create: `src/components/AnomalyCharts.tsx`
- Create: `src/components/DataQualityPanel.tsx`
- Create: `src/components/SynthesisPanel.tsx`
- Create: `src/components/AnomaliesTable.tsx`
- Create: `src/components/EvidenceDrawer.tsx`
- Modify: `src/routes/index.tsx`

**Interfaces:**
- Consumes: `src/engine/schemas.ts`, `src/engine/computeFalsePositiveRate.ts`, `src/engine/computeRuleBreakdown.ts`, `src/engine/buildMarkdownReport.ts`, `src/engine/buildJsonReport.ts`, `src/server/functions/*`, `src/components/AppErrorBoundary.tsx`
- Produces: Complete interactive Mantine 9 SPA dashboard (1 named component per file, default Mantine theme/palette/spacing, zero React unit tests).

- [ ] **Step 1: Build `AppLayout.tsx` and `RunSidebar.tsx`**

- `src/components/AppLayout.tsx`:
  - Mantine `AppShell` (`header={{ height: 60 }}`, `navbar={{ width: 290, breakpoint: "md", collapsed: { mobile: !opened } }}`).
  - Header: mobile `Burger`, app title `"Operational Anomaly Assistant"`, active run name + source `Badge`, AI mode `Badge` (`Gemini Live` / `Demo Mode` / `Fallback Used`), and **Export Report** `Menu` using Mantine 9.9 `DownloadTrigger` for both Markdown (`.md`) and Audited JSON (`.json`).
- `src/components/RunSidebar.tsx`:
  - `@mantine/dropzone` accepting `text/csv` (max 5 MB), reading text via `file.text()` and calling `onUploadCsv(file.name, text)`.
  - **Sample Datasets** section: 3 one-click buttons (`Clean Baseline`, `Incident Burst`, `Corrupted Feed`) with concise subtitles.
  - **Analysis History** section: persisted `RunSummary` list with timestamp, anomaly count `Badge`, active highlight, and delete `ActionIcon`.
  - **Rule Thresholds** collapsible section (`Collapse` + toggle): `NumberInput` controls for all 8 fields of `RuleThresholds` + `Re-run Rules` and `Reset Defaults` buttons.

- [ ] **Step 2: Build `SummaryStats.tsx`, `AnomalyCharts.tsx`, and `DataQualityPanel.tsx`**

- `src/components/SummaryStats.tsx`: `SimpleGrid` (`cols={{ base: 1, sm: 2, lg: 4 }}`) of `Paper withBorder p="md" radius="md"` containing 4 Mantine 9 `Stat` cards (`animate`, `loading`, `thousandSeparator`): Rows Analyzed, Data Quality Issues, Anomalies Flagged, False-Positive Rate (`"N/A"` when `null`).
- `src/components/AnomalyCharts.tsx`: `SimpleGrid` (`cols={{ base: 1, lg: 2 }}`) wrapped in `AppErrorBoundary`:
  1. **Activity & Anomalies Over Time**: `@mantine/charts` `BarChart` fed by `run.timelineBuckets`.
  2. **Breakdown by Rule**: `@mantine/charts` stacked `BarChart` fed by `computeRuleBreakdown(run.anomalies, run.triage)` updating live on triage.
- `src/components/DataQualityPanel.tsx`: yellow/amber `Alert` when `dataQuality.quarantinedCount > 0` with issue counts and collapsible `Table` of exact CSV `lineNumber`, `reasons`, and raw fields; subtle green confirmation note when `0`.

- [ ] **Step 3: Build `SynthesisPanel.tsx`, `AnomaliesTable.tsx`, and `EvidenceDrawer.tsx`**

- `src/components/SynthesisPanel.tsx`:
  - Verification status `Badge` (`Verified` / `Demo Mode` / `Fallback Triggered`), `Stale — thresholds changed` warning `Badge` when `synthesis.stale`, `Regenerate` button, and `Simulate Hallucination` button.
  - Dismissible **Hallucination Simulation** panel (ephemeral UI state only): shows synthetic flawed claims, exact `VerificationViolation` list caught by `verifySynthesis`, and verified fallback output.
  - Two clearly separated sections (`SimpleGrid cols={{ base: 1, md: 2 }}`): **Measured Facts (Verified)** with clickable `anomaly_id` `Badge` pills (`onSelectAnomaly`), and **Unverified Hypotheses** (with `Suggested check`) + **Data Limitations**.
  - Expandable **Verification Audit** details (provider, mode, model, attempts, `verifierPassed`, `violationsCaught`, `fallbackReason`).
- `src/components/AnomaliesTable.tsx`:
  - Filter bar (`MultiSelect` Rule, `Select` Severity, `Select` Triage Status, `TextInput` search across `id`/`accountId`/`eventIds`) + `DataTable` from `mantine-datatable` with sortable columns (ID, Rule, Severity, Account, Measured vs. Threshold, CSV Lines, Triage Status) and row-click selection.
- `src/components/EvidenceDrawer.tsx`:
  - Right slide-over `Drawer` (`size="lg"`) displaying anomaly title, ID, rule, severity, measured vs. threshold, exact CSV `rowNumbers`, raw `evidenceRows` table, and **Human Triage** editor (`SegmentedControl` + `Textarea` note + `Save Triage`).

- [ ] **Step 4: Wire workspace in `src/routes/index.tsx`**

- Load bootstrap data on mount via `getAppBootstrapFn()`.
- Show clean welcome empty-state card when no runs exist yet (one-click sample buttons + upload hint).
- Wire all 9 server functions with loading states, actionable error `Alert` banners (including `CsvValidationError` missing headers), and traceability loop (clicking an `anomaly_id` pill in `SynthesisPanel` highlights the row and opens `EvidenceDrawer`). Clear ephemeral hallucination simulation banner on run switch or regeneration.

- [ ] **Step 5: Verify full build, typecheck, lint, formatting, and unit tests**

Run: `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`
Expected: All checks and build PASS with 0 warnings/errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/ src/routes/index.tsx
git commit -m "feat(ui): build Mantine 9 anomaly dashboard, charts, datatable, and evidence drawer"
```

---

### Task 9: Documentation (`README.md`) & Final Verification Pass

**Files:**
- Create: `README.md`

**Interfaces:**
- Consumes: Final implemented architecture, scripts, sample datasets, and design doc
- Produces: Reviewer-ready `README.md` covering all brief requirements

- [ ] **Step 1: Write `README.md`**

Include clear English sections covering:
1. **Overview** — Trial #5 Operational Anomaly Assistant and core principle (deterministic detection first, verified AI synthesis second).
2. **Quick Start & Reproducible Demo Without an API Key** — Node 22+ & pnpm 12+, `pnpm install`, `pnpm dev` (works immediately in Demo Mode with zero API key), optional `.env` from `.env.example` for live Gemini (`gemini-2.5-flash`), production `pnpm build && pnpm start`.
3. **Bundled Sample Datasets** — `samples/clean_baseline.csv`, `samples/incident_burst.csv`, `samples/corrupted_feed.csv`.
4. **Architecture & Trade-Offs** — `src/engine/` (1 named function per file + colocated unit tests) vs `src/server/` vs `src/components/`, explicit assumptions, and summary of the 3 approaches considered (TanStack Start SPA + pure server engine vs browser-side detection vs plain Vite + Hono).
5. **AI Reliability & Anti-Hallucination Controls** — strict input boundary (no raw CSV to LLM), structured JSON schema (`measured_facts` vs `hypotheses` vs `data_limitations`), deterministic post-verifier, 1-retry + automatic fallback, and non-destructive **Simulate Hallucination** control.
6. **Testing & Quality Gates** — `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm sheriff`, `pnpm format:check`, and rationale (pure-function colocated unit tests in v1; Playwright E2E planned next).
7. **Known Limitations & Production Monitoring** — the 4 residual failure modes and concrete production detection/monitoring strategies from the design doc.

- [ ] **Step 2: Run full verification suite**

Run: `pnpm format:check && pnpm typecheck && pnpm lint && pnpm sheriff && pnpm test && pnpm build`
Expected: Every check passes cleanly with 0 errors and 0 warnings.

- [ ] **Step 3: Verify git cleanliness (no secrets, no `data/runs/`, no `.DS_Store`)**

Run: `git status`
Expected: Clean working tree after commit, `.env` and `data/runs/` untracked/ignored.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: add comprehensive README covering setup, architecture, guardrails, and limitations"
```
