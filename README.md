# Operational Anomaly Assistant

Trial #5 (_Assistente AI per analisi di anomalie operative_) — an app for analyzing payment and operational transaction CSVs. Deterministic validation and rule detection run first; AI synthesis runs second and is gated by a deterministic post-verifier.

The app works end to end without an API key: when `GEMINI_API_KEY` is unset, it automatically runs in reproducible offline **Demo Mode** using the same schema and verification pipeline.

## Quick start

Requires Node.js 26+ and pnpm 12+.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

### Optional live Gemini setup

```bash
cp .env.example .env
```

Set `GEMINI_API_KEY` in `.env` (kept server-side only) and restart `pnpm dev`.

- `GEMINI_API_KEY` — leave empty for Demo Mode; set with `DEMO_MODE=auto` to use Gemini.
- `GEMINI_MODEL` — defaults to `gemini-2.5-flash`.
- `DEMO_MODE` — `auto` (default) or `true` (force Demo Mode).

### Production build

```bash
pnpm build && pnpm start
```

## 2-minute demo

1. Open **New Analysis** (`/new-analysis`) and run **Corrupted Feed**.
2. On the run page, review **Summary**, **Verified Facts** vs. **AI Synthesis** (unverified hypotheses, suggested checks, **Data Limitations**, and **Verification Audit**), **Malformed Rows**, and **Anomalies**.
3. Click any anomaly to open its detail page, inspect **Evidence Rows**, update **Human Triage** (`Confirmed`, `False positive`, or `Under scrutiny`), and click **Save Triage**.
4. Check the updated **False-Positive Rate** on the run or **Overview** (`/`), or export the run as **Markdown** or **JSON**.
5. Optionally upload `samples/heavy_anomalies.csv` or tune default thresholds in **Settings** (`/settings`) before running a new analysis.

## Sample datasets

Four synthetic CSVs with no real PII live in `samples/`:

- `samples/clean_baseline.csv` — normal traffic (0 anomalies, 0 malformed rows).
- `samples/incident_burst.csv` — triggers all four detection rules.
- `samples/corrupted_feed.csv` — valid transactions and anomalies mixed with 9 malformed rows.
- `samples/heavy_anomalies.csv` — larger stress dataset (232 rows, 45 anomalies across all 4 rules).

## Architecture & assumptions

- **Three-layer split:** pure detection/verification logic (`src/engine/`), server persistence & AI orchestration (`src/server/`), and client UI (`src/components/`, `src/routes/`).
- **Local persistence:** runs and workspace settings are stored in a local SQLite database (`data/app.db`, gitignored). Raw CSV text is not persisted; saved runs are immutable except for human triage updates.
- **CSV contract:** requires `event_id`, `timestamp` (ISO-8601), `account_id`, `amount` (finite `>= 0`), `currency` (3-letter code), and `status` (`completed`, `failed`, `pending`, `reversed`), with common header aliases normalized automatically. Optional: `type`, `country`. Upload cap: 5 MB / 20,000 rows.
- **Malformed rows:** invalid rows are recorded with exact 1-based CSV line numbers and reason codes and excluded from all calculations.
- **Detection rules:** configurable in **Settings** and snapshotted onto each run:
  - `DUPLICATE_TRANSACTION` — repeated `event_id`, or same account + amount + currency within a short window.
  - `ABNORMAL_TRANSACTION` — amount above a hard cap or per-currency MAD bound (with a minimum-sample guard).
  - `TOO_MANY_EVENTS` — single account exceeding an event limit in a rolling window.
  - `REPEATED_FAILURES` — repeated `failed` transactions for one account in a rolling window.
- **False-positive rate:** `false_positive / (confirmed + false_positive)`, shown as `N/A` until at least one anomaly is triaged as confirmed or false positive.

## AI reliability & guardrails

1. **Structured input only:** Gemini receives data-quality totals and up to 50 severity-ranked anomaly summaries — never raw CSV text or malformed row bodies.
2. **Schema-constrained output:** responses are requested as JSON matching a strict schema separating `measured_facts`, `hypotheses`, and `data_limitations`, then validated before use.
3. **Deterministic post-verifier:** rejects empty sections, unknown or missing anomaly ID citations, ungrounded numbers in `measured_facts` (with CSV row numbers only allowed inside explicit line/row references), causal or speculative language in `measured_facts`, and missing malformed-row caveats in `data_limitations`.
4. **Retry & fallback:** on format or verification failure, Gemini is retried once with the exact violations. If the retry fails (or on timeout/API error), the system automatically falls back to deterministic synthesis and records the full audit trail.

## Tests

```bash
pnpm merge-checks   # format, typecheck, lint, unit tests, production build
pnpm test           # unit tests only (offline, no API key)
pnpm test:e2e       # Playwright smoke tests (isolated in-memory DB, Demo Mode)
```

## Known limitations & production monitoring

- **Scope of detection:** The four explicit rules prioritize explainability over broad coverage, so novel patterns outside those rules can go undetected. In production, periodic reviews against labeled incident datasets help identify new rules to add.
- **Threshold drift & false positives:** Traffic patterns and currency distributions shift over time, which can make static thresholds noisy. Tracking per-rule false-positive rates from human triage flags when thresholds need recalibration.
- **AI synthesis quality:** Even with schema validation and deterministic post-verification, LLM phrasing or hypotheses can degrade across model updates or edge-case inputs. In production, logging verifier rejection, retry, and fallback rates alongside periodic human spot-checks catches regressions early.
