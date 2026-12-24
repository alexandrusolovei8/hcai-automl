# ROADMAP — hcai-automl

From bachelor's thesis (defended version, old repo `TFG-AutoML`) to portfolio piece in this new repo, started with a
clean history: a human-centred AutoML web app
(FastAPI + AutoGluon + PostgreSQL, Angular + Material) with explainability, model comparison and bias analysis.

Execution order: **M0 → M1 → M2 → M3 → M4 → M5 → M6 (AutoML MCP server) → M7 → Portfolio**.
Sources: the improvement proposal ("Propuesta de mejoras: plataforma AutoML") built from the three heuristic
evaluations (HCAI matrix question ids in brackets, e.g. [13.29]) and a read of this code.

Legend per milestone: **Deliverable** · **Acceptance** (how it's tested) · **Claude Code** feature used ·
**SE concept** practiced. A milestone only gets a Claude Code feature when the work needs it; features already
learned in `hanzi-srs` are reused, not repeated for their own sake.

---

## M0 — Freeze, reproducible setup & CI

- [ ] Tag the defended version `v1.0-tfg` in the old repo `TFG-AutoML` (the thesis must stay reproducible)
- [x] New repo with clean history: source only (no `.env`, models, datasets, venv, old git history with the DB password)
- [x] `DATABASE_URL` from the environment (was hard-coded with the password); dedicated DB role `hcai` + database `hcai_automl` instead of the `postgres` superuser; new `JWT_SECRET_KEY`
- [x] Remaining config from environment: `COOKIE_SECURE`, `CORS_ORIGINS`, frontend `apiUrl`. The frontend URL is build-time (Angular has no runtime env): `ng serve` uses `http://localhost:8000`, the production build uses same-origin `/api` behind the reverse proxy that Docker will add
- [x] `backend/requirements-dev.txt` (pytest, ruff) + `backend/pyproject.toml` with ruff and pytest config (`slow` marker)
- [x] Pin dev tool versions; add Prettier as a frontend devDependency (the hook already uses it once installed): pytest 9.2.0, ruff 0.17.6, prettier 3.10.1
- [x] First run of `ruff format` + `ruff check --fix` over the backend, in its own `style:` commit (ruff 0.17.6)
- [x] `docker-compose.yml`: postgres + backend + frontend, one `docker compose up` from a clean clone; named volumes for models and datasets. Backend image: Python 3.10 slim, CPU-only PyTorch, non-root user; frontend: Angular build served by nginx, which proxies `/api` to the backend (same origin, no CORS). Also fixed `package-lock.json`, which was out of sync with `package.json` so `npm ci` failed
- [x] GitHub Actions (`.github/workflows/ci.yml`) on every push to `main` and every PR: backend (ruff check, ruff format --check, pytest fast + slow, MCP contract tests), MCP server tests, frontend (npm ci, lint, Prettier check, Vitest, production build) and a `docker compose build`; actions pinned to commit SHAs, read-only token. GitHub secret scanning + push protection enabled on the repo. The frontend sources got their first Prettier pass in a `style:` commit (`endOfLine: auto` keeps CRLF on Windows)

**Acceptance:** fresh clone → `docker compose up` → register, train on OpenML task 31 (credit-g), predict; CI green on a PR.
**Claude Code:** CLAUDE.md + `.claude/settings.json` permissions (deny reading `.env`, ask before `git push`) + hooks (moved here from M1 so quality is enforced from the first commit) — PostToolUse: `ruff format` + `ruff check --fix` on edited `.py`, Prettier + ESLint on edited frontend files (exit 2 if errors remain). Stop: `ruff check` + `pytest -m "not slow"` + `tsc --noEmit` on uncommitted changes, block once, then warn (same loop safety as `hanzi-srs`). Training tests and `ng test` stay out of the hooks: they take minutes.
**SE concept:** 12-factor configuration, least privilege (DB role), reproducible environments (containers), CI as the quality gate.

## M1 — Fixes the experts and the code found (proposal phase 0)

- [x] ROC curve: replace `fpr[::step]` subsampling with `np.interp` of TPR over 101 fixed FPR points (0–1), keep (0,0) and (1,1); add the random-classifier diagonal and the AUC in the chart [02.04, 08.03]
- [x] Ownership: `user_id` on `ProjectContext`; one reusable dependency `get_owned_project(project_id)` used by every `/{project_id}/…` endpoint; `/ready-models` filtered by the current user [12.06]. `db/assign_orphan_projects.py <email>` gives pre-existing projects an owner
- [x] Alembic introduced for this first schema change (`create_all` stays only for tests): `0001` thesis schema, `0002` owner, `0003` error message. The app runs `upgrade head` at startup and stamps pre-Alembic databases (`db/migrate.py`); checked on PostgreSQL 16 and SQLite
- [x] Uploads: `/get-columns` requires auth; extension allow-list and size limit (413, `MAX_UPLOAD_MB`, default 500); errors without internal details. Files go to `user_datasets/user_<id>/`, the client only gets the file name, and `/save-configuration` resolves it inside the caller's folder (it used to accept any server path). OpenML endpoints require a session too
- [x] Metrics say which set they were computed on ("test set, 20 % of your data, 200 rows") [04.04, 01.07]: `evaluation` in `metrics.json` (source, rows, train rows, test fraction), one sentence above the metrics in the UI
- [x] Failed training stores a user-facing `error_message` on the project and the UI shows it with what to do: `UserFacingError` for our own messages, a generic one for anything else

**Acceptance:** pytest: ROC starts at (0,0) and ends at (1,1) for a near-perfect classifier; user B gets 404 on user A's project for every endpoint (parametrized over the routes); oversized upload → 413; migration up/down on an empty DB.
**Claude Code:** nothing new — the hooks from M0 enforce the failing-test-first fixes.
**SE concept:** Authorization as a cross-cutting dependency (defense in depth); regression tests written before the fix; versioned schema migrations.

## M2 — Experiments & AutoML configuration (proposal phase 1)

- [x] `Experiment` entity (`experimentos`): project, config (JSON), model path, main metric, best model, seed, durations, status (`pending/training/ready/failed/cancelled`), created_at. A project (dataset + columns) has many experiments; the *active* one answers predictions and the user can switch. Migration `0004` turns every trained project into its first experiment (nothing to retrain)
- [x] Save AutoGluon's leaderboard (`leaderboard.json`, scored on the test set) and the exact config (`config.json`) after every run
- [x] Configurable parameters in two layers: basic (quality = `presets`, `time_limit`) and "Opciones avanzadas" (open by default for expert users: `eval_metric` per problem type, model families via `excluded_model_types`, test split % + seed, excluded columns, `prediction_length` for time series). Each control states its expected effect; risky combinations warn (slow preset with little time, one or no family left, unusual test size, half the columns excluded, long horizon) [13.14, 13.15, 13.18, 13.19, 05.04]. Options come from `GET /dataset/training-options`; the backend validates against the project
- [x] Training stages stored on the experiment (preprocessing, fitting models n/≈m with the current model, ensembling, metrics) and polled by the UI with a determinate bar (larger of models done and time used, never 100 % before the end)
- [x] Cancel a running training [03.06] (AutoGluon callback stops before the next model; time series between stages; the run is kept as `cancelled` without files); confirm before cancel, retrain and delete [05.02]. One training per project at a time (409); runs interrupted by a server restart are failed at startup

**Acceptance:** two runs on the same dataset with different configs are both kept and reloadable; same config + same seed reproduces the split and the metric within tolerance (slow test, `time_limit=20` on a small OpenML task); benchmark table regenerated (below).
**Done:** fast tests for the API rules and the training flow (fake fit), slow tests with real AutoGluon (`time_limit=20`: same seed → same split and AUC within 0.01; files and excluded families; cancel stops after one model); migration `0004` checked on SQLite and PostgreSQL 16. Benchmark suite uses scikit-learn's bundled datasets instead of OpenML (offline and reproducible; `--openml 31` adds credit-g when reachable).
**Claude Code:** Skill `benchmark` (`.claude/skills/benchmark/`, script `backend/benchmarks/run_benchmark.py`) — runs a fixed suite of small tasks (binary, multiclass, regression, one time series) with a given config, writes `docs/benchmarks.md` (metric, time, best model) and diffs it against the previous run. Run once **before** M2 as the baseline, then after every change to training. It earns its place because the procedure repeats and the table ends up in the README.
**SE concept:** Domain modelling (one-to-many experiments), reproducibility (seed + persisted config), long-running jobs with observable progress.

## M3 — Compare models & make the AI visible (proposal phase 2)

- [x] "Top models" within one run from the leaderboard: top 3 with bars (basic), full table (expert) [13.29–13.32]
- [x] "My experiments" screen [06.04]: pick 2–3 runs, side by side metrics, overlaid ROC / confusion matrices, feature-importance diff, and one sentence generated from the numbers ("B is 3 points more accurate but 4× slower to predict")
- [x] "AI-generated" badge on everything the model produces; "Your data" / "OpenML" on everything else [01.04, 11.01, 11.02]
- [x] Model card for every user level (name, date, winning algorithm, training time, main metric + the set it was computed on) [01.06]
- [x] Side navigation (New training, My experiments, Predict; Home arrives with the M5 dashboard) and a step header for the training flow [01.01, 06.02, 13.23]. The header is a read-only `lib-step-indicator`, not `mat-stepper`: the four steps keep their own buttons and validation, so moving them into a stepper would be a rewrite for no user-visible gain
- [ ] Playwright e2e of the comparison against a seeded DB (not run yet: needs the Playwright MCP on the dev machine). The comparison rules are covered by unit tests (`model-insights.spec.ts`) and component tests (`experiments.spec.ts`, badges, top models, model card)

**Acceptance:** component tests for the comparison sentence and the badge rules; Playwright e2e against a seeded DB with two pre-trained fixture experiments (no training in e2e): compare them and see the sentence.
**Claude Code:** MCP — Playwright server (reused from `hanzi-srs`): Claude drives the real app to check the new flows and takes the screenshots for the README.
**SE concept:** Comparing results fairly (same test set, same metric); Angular component composition; e2e tests with seeded fixtures instead of slow real work.

## M4 — Data quality, bias & uncertainty (proposal phase 3)

- [x] EDA on upload: nulls per column, target imbalance, categories under 5 % of rows, numeric outliers, likely ID columns; each warning says what it means and what to do [12.01, 12.02]
- [x] Group analysis: user picks sensitive columns; per group rows, % in train / test, main metric; worst group highlighted [12.03, 12.04]
- [x] Fairness metrics for classification: demographic parity difference and equal opportunity difference (plain pandas, no new dependency; tested against hand-computed values)
- [x] High criticality projects get group analysis by default and an explanation of consequences [10.05]
- [x] Mitigation: retrain without sensitive columns and compare with M3 (group analysis keeps excluded columns, so the comparison still shows each group)
- [x] Per-prediction confidence from `predict_proba` (probability of the *predicted* class, AutoGluon may calibrate the threshold), low-confidence flag; time-series 80 % band
- [x] Out-of-range warning at prediction time (store min / max / known categories at training) [05.06]
- [x] SHAP cost warning before computing on large datasets or ensembles [02.06]
- [x] `ml-reviewer` subagent (`.claude/agents/ml-reviewer.md`) run on the M4 diff: it found 4 bugs (confidence of the wrong class, CSV dtype round-trip zeroing group accuracy, equal opportunity driven by 1-positive groups, misleading ID advice), all fixed with regression tests. Not yet run on the M2 diff
- [ ] Known gap: the upload data check profiles the whole file, test rows included (column-level checks only, nothing is fitted); profiling only the training part needs the split settings, which are chosen one step later

**Acceptance:** unit tests for each fairness metric against hand-computed values on a tiny dataset; a synthetic dataset with a planted biased group shows that group as worst; EDA fixtures trigger each warning exactly once.
**Claude Code:** Subagent `ml-reviewer` (read-only, isolated context) — reviews diffs for ML correctness: train/test leakage, metrics computed on the wrong split, target or ID columns used as features, unseeded randomness, fairness metrics computed on train. Run on the M2 diff too. It is worth it here because these bugs pass every test and look plausible in review.
**SE concept:** Data validation at the boundary; testing statistical code with known answers; responsible-AI requirements as testable features.

## M5 — Visual polish & accessibility (proposal phase 4)

- [x] Design tokens in `_variables.scss` (primary, AI, user data, warning, error) used by components and Chart.js; remove hard-coded colours (e.g. `#f1c40f`). Tokens are CSS custom properties (light and dark values in `_colors.scss`), every pair checked for 4.5:1 contrast
- [x] Results hierarchy: summary card with 2–3 key numbers and a plain-language sentence on top, charts in tabs below
- [x] Glossary as tooltips on technical terms; full glossary as a help page [02.02]. Built-in definitions ship with the app; the DB glossary for the user's level is added on `/ayuda`
- [x] Home dashboard after login (latest experiments, status, metric)
- [x] WCAG AA: contrast, criticality warnings not by colour only, visible keyboard focus, text alternatives for charts; also page titles, `lang="es"`, one `<main>`, a skip link and labelled icon buttons
- [x] Optional dark mode via Material theming (follows the system setting until the user picks one)
- [ ] axe in the Playwright e2e suite (pending with the M3 e2e). Checked meanwhile with a one-off Playwright + axe-core script against the built app with mocked API: 0 serious or critical violations on 7 screens in light and dark; skip link and focus outline checked by keyboard

**Acceptance:** axe checks in the Playwright e2e with zero serious violations; keyboard-only run of the training flow.
**Claude Code:** nothing new — reuses the Playwright MCP for visual checks.
**SE concept:** Design systems (tokens), accessibility as a requirement with automated checks.

## M6 — AutoML MCP server

- [x] `mcp/` package (official Python MCP SDK) as a thin client of the REST API, authenticated with a personal API token (new: hashed tokens per user, revocable). Lives in `mcp-server/` (package `hcai_mcp`, so it never shadows the SDK's `mcp`); SDK `mcp==2.3.0` (`MCPServer` API). Tokens: `tokens_api` table (migration 0005), SHA-256 only, `Authorization: Bearer`, managed from the browser session only (a token cannot mint or revoke tokens); UI in Inicio → Acceso para asistentes
- [x] Tools: `list_projects`, `get_experiment` (metrics, leaderboard, config), `compare_experiments`, `start_training` (config validated by the same schema as the UI), `get_training_status`, `explain_prediction`; also `list_experiments` and `get_group_analysis` (needed for the demo's "worst group")
- [x] Read-only by default; `start_training` needs an explicit flag in the server config (`HCAI_ALLOW_TRAINING=1`; without it the tool is not even listed)
- [ ] Short demo: "train credit-g with the fast preset, compare with my last run and tell me which group the model treats worst" (to record on the dev machine with Claude Desktop; setup in `mcp-server/README.md`)
- [ ] MCP Inspector check on the dev machine. Done meanwhile: a real stdio session (SDK client) initializes and lists the 7 read-only tools; contract tests (9) run every tool against the real routers on seeded SQLite, revoked token included

**Acceptance:** MCP Inspector lists the tools; contract tests run every tool against the API with a seeded DB; a revoked token is rejected.
**Claude Code:** MCP — building one, not only using one. It makes sense because the app is already an API whose natural client is an agent; the server reuses the API's validation and ownership checks instead of touching the DB.
**SE concept:** Adapter over a public API (ports & adapters), API tokens for machine clients, least privilege.

## M7 — Try it in a minute, ask "what if?"

- [x] Expertise level fixed (six right answers gave Medio, never Alto) and switchable from the account menu (`PATCH /auth/me`)
- [x] What-if simulator: `GET /datasets/{id}/input-schema` + `POST /datasets/{id}/predict-one`, live prediction and SHAP explanation of one hand-written row
- [x] Three bundled synthetic datasets that fill in the training form with one click (`backend/sample_datasets/`)
- [x] Model card download (Markdown), project deletion, training indicator in the navigation bar
- [x] The chosen problem type reaches AutoGluon; stratified holdout split for classification (benchmark: every task within noise); ML endpoints are plain `def`, so they no longer block the event loop; LRU model cache
- [x] Expired sessions (401) go back to login and return to the same page; Spanish locale, landing page, login, register and 404
- [ ] Known gap: with `lightning` 2.6 AutoGluon 1.4 cannot reload one of its deep time-series models (`torch.load` with `weights_only`), so it skips that model and trains the rest. Pinning `lightning` below 2.6 is the likely fix, not tested yet

## Portfolio

- [x] README: English summary, Spanish guide, architecture diagram, Docker quick start
- [ ] README, still to add: GIF of the main flow, screenshots, benchmark table, "What the expert evaluation changed" (before / after), "How I used Claude Code" (CLAUDE.md, hooks, `benchmark` skill, `ml-reviewer` subagent, Playwright MCP, AutoML MCP server — and what was left out on purpose)
- [ ] `docs/decisions/` — short ADRs: AutoGluon vs alternatives, experiments model, ownership dependency, MCP over the API instead of the DB
- [x] LICENSE (MIT)
- [ ] Link to the thesis (PDF) and the `v1.0-tfg` tag of the old repo
- [ ] Optional: `anthropics/claude-code-action` PR review, only if it is not already shown in `hanzi-srs`

---

## Left out on purpose

- **Postgres MCP server:** SQLAlchemy models + tests already cover the DB; giving Claude direct DB access adds risk and teaches nothing new.
- **Custom slash commands:** no repeated checklist yet that a skill or CI does not already cover.
- **`test-writer` subagent:** already shown in `hanzi-srs`.
- **Job queue (RQ / Celery + Redis):** only if concurrent training becomes a real problem; until then limit simultaneous trainings to one per user.
- **UI translation:** UI strings stay in Spanish (users and experts are Spanish speakers); i18n is a later phase.
