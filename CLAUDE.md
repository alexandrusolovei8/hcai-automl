# CLAUDE.md

Human-centred AutoML web app (bachelor's thesis, now a portfolio piece): users upload a dataset or pick an OpenML task,
describe its columns, train with AutoGluon, then predict and inspect metrics and SHAP explanations. The UI adapts to
the user's experience level and the project's criticality. See `ROADMAP.md` (milestones) and `README.md` (setup).

## Language rules

- Code, identifiers, comments, commits, PRs and technical docs: **English**.
- Conversation with the user: **Spanish**.
- UI strings and API error messages shown to users: **Spanish** (for now; i18n is a later phase).
- Existing Spanish comments and identifiers: translate only in files you are already changing. No repo-wide renames. DB table names (`usuarios`, `contexto_proyecto`, …) stay as they are.

## Commands (Windows, PowerShell)

Backend (from `backend/`, venv in `backend\venv`, Python 3.10):

- `python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000` — API at :8000, docs at `/docs`
- `python -m pytest -m "not slow"` — fast tests (`tests/` uses `unittest` classes; pytest runs them). `-m slow` trains real models.
- `python -m ruff format` / `python -m ruff check --fix` — config in `backend/pyproject.toml`
- Dev tools: `pip install -r requirements-dev.txt` (includes `requirements.txt`).
- `python -m benchmarks.run_benchmark --label "<change>"` — fixed benchmark (skill `benchmark`), writes `docs/benchmarks.md`. Run it before and after any change to training.
- Schema changes: edit `db/models.py`, then `alembic revision --autogenerate -m "..."` and review the file in `migrations/versions/`. The app runs `upgrade head` at startup (`db/migrate.py`); tests build tables with `create_all`.
- Needs `DATABASE_URL` and `JWT_SECRET_KEY` in the repo-root `.env` (`db/database.py` and `auth_utils.py` raise at import without them). Local DB: role `hcai`, database `hcai_automl` (README).

Frontend (from `frontend/`, Angular 21, npm 11.6.2):

- `npm start` (:4200), `npm test` (Vitest via `ng test`), `npm run lint`, `npm run build`

Docker: `docker compose up --build` from the repo root (needs `POSTGRES_PASSWORD` and `JWT_SECRET_KEY` in `.env`; app at :8080). CI: `.github/workflows/ci.yml` runs ruff, all backend tests (fast + slow), the MCP server tests, frontend lint + Prettier check + Vitest + production build, and `docker compose build`. Keep actions pinned to commit SHAs.

## Claude Code hooks (`.claude/settings.json`, scripts in `.claude/hooks/`)

- **PostToolUse (Edit|Write):** `ruff format` + `ruff check --fix` on edited `backend/**/*.py`; Prettier + `eslint --fix` on edited frontend files. Remaining errors come back as exit 2 and must be fixed.
- **Stop:** on uncommitted changes, `ruff check` + `pytest -m "not slow"` (backend) and `tsc --noEmit` for app and spec configs (frontend). Blocks once on failure; on the automatic retry it only warns (`stop_hook_active`). Skips when nothing changed since the last green run (cache in `.claude/cache/`). Missing venv or `node_modules` only warns.
- Slow AutoGluon tests and `ng test` are not in the hooks (minutes); CI runs them.
- Hooks are Node scripts run without a shell (Windows/Linux parity); Python runs from `backend/venv`.

## Architecture

```
Angular (pages/, shared/components/, core/services) ──HTTP + cookie JWT──► FastAPI routers
routers/ ──► services/ ──► AutoGluon (TabularPredictor / TimeSeriesPredictor), OpenML, SHAP
   │             └──► files: backend/user_datasets/user_<id>/ (uploads),
   │                        backend/user_models/project_<id>/experiment_<id>/ (model, metrics, leaderboard, config JSON)
   └──► db/ (SQLAlchemy, PostgreSQL; schema managed by Alembic in backend/migrations/)
```

- `backend/routers/`: `dataset.py` (upload, OpenML columns, save configuration, start training with a `TrainingConfig`, status with progress, experiments: list / detail / activate / cancel / delete, training options, `GET /dataset/projects` = the user's projects with experiment counts), `prediction.py` (ready models, metrics, best model, feature importance, batch predict, SHAP explain, data dictionary), `auth.py`, `glossary.py`.
- Experiments: a project (dataset + column roles) has many `Experiment` rows (`experimentos`), one per training run, each with its `TrainingConfig` (`schemas/training.py`), seed, status `pending → training → ready | failed | cancelled`, progress (stage, models done) and results. The project's *active* experiment answers predictions; its `model_path` / `problem_type` are copied onto the project, so prediction code only reads the project. A successful run becomes active; the user can switch back. `services/experiments.py` holds these rules.
- `backend/services/`: `automl.py` is the training core without the database (`fit_tabular`, `fit_time_series`; used by the app and the benchmark): it writes `metrics.json`, `leaderboard.json` and `config.json`, reports progress through a `ProgressReporter` and stops on cancel through an AutoGluon callback (time series stop between stages). `dataset_training.py` runs one experiment as a FastAPI `BackgroundTask` in the same process and stores progress and the outcome; experiments left running by a restart are failed at startup. `metrics_calculator.py` writes metrics / ROC / feature importance as JSON next to the model; `model_cache.py` keeps loaded predictors keyed by model folder; `shap_service.py`, `timeseries_service.py`, `dataset_loader.py` (files + OpenML).
- `backend/schemas/`: Pydantic request/response models and enums (`ProblemTypeEnum`, `ProjectStatus`, `ExperimentStatus`, `CriticalityEnum`); `training.py` is the training configuration (defaults = the original behaviour).
- Auth: JWT in an httpOnly cookie `session_token`; `get_current_user` dependency.
- Uploads: always through `services/uploads.py` (`save_upload` checks extension and size; `resolve_user_dataset` maps a file name from the client to the caller's folder). Never use a path sent by the client.
- Training errors: raise `services.errors.UserFacingError` with a Spanish message that says what to do; it is stored as `error_message` and shown in the UI. Other exceptions get a generic message.
- Ownership: every `/{project_id}/…` endpoint takes the project through `Depends(get_owned_project)` (`services/project_access.py`), which answers 404 for other users' projects. New endpoints must do the same; `tests/test_project_ownership.py` fails if a project route is not listed there.
- `frontend/src/app/`: `pages/` (dataset-config = training flow, experiments = "Mis experimentos" comparison of 2–3 runs, prediction, login, register-user, home), `shared/components/` (`lib-*` reusable components, `charts/` with Chart.js via ng2-charts), `core/` (services, guards, interfaces). Mappers convert API shapes to view models. `core/utils/model-insights.ts` holds the pure rules shown in the UI: source badges (AI / Tus datos / OpenML), model family names, top-models ranking (by validation score, test score shown), the comparison sentence, the comparability warning and the feature-importance diff; test them there, not in components. Anything the model produces carries `<lib-source-badge kind="ai">`. `lib-navbar` is the side navigation of the signed-in area. M4: `services/data_quality.py` (upload checks, `POST /dataset/data-quality`), `services/fairness.py` (group snapshot of the test set at training: `test_groups.csv` + `groups.json`, fairness metrics, `GET .../experiments/{id}/groups`), `services/input_checks.py` (`feature_ranges.json`, out-of-range notes), `confidence_of` in `services/prediction.py`, `shap_cost` in `services/shap_service.py`. Group and fairness numbers come from the test split only; labels go through `fairness.label_text` so a float test file matches an int model. Before committing changes to training, metrics or fairness code, run the `ml-reviewer` subagent on the diff. M5: colours live only in `src/styles/_colors.scss` (`$light-tokens` / `$dark-tokens`, emitted as `--hc-*` custom properties; SCSS `$vars` point at them), so never write a hex colour in a component; Chart.js reads the same tokens through `core/theme/theme-colors.ts` and charts redraw on `ThemeService.changes`. Dark mode is the `dark-theme` class on `<html>`. Technical terms go through `<lib-term label="…">` (definitions in `core/utils/glossary-terms.ts`); every chart canvas has `role="img"` and a text `description` from `core/utils/chart-descriptions.ts`. Pages: `pages/dashboard` (`/inicio`, landing after login) and `pages/help` (`/ayuda`). The app is zoneless: update the view with signals or `markForCheck`, not by mutating fields after an HTTP call. M6: `mcp-server/` is the MCP server (package `hcai_mcp`, own venv and `requirements.txt`): `client.py` talks HTTP with a personal token, `tools.py` holds the tool logic as plain functions (contract-tested against the real routers with the backend venv), `server.py` only registers them. Never let it touch the DB or re-implement API checks. `start_training` is registered only with `HCAI_ALLOW_TRAINING=1`. API tokens: `services/api_tokens.py`, `Authorization: Bearer hcai_…` accepted by `get_current_user`; token management routes use `get_session_user` (cookie only). Never log or print a token. M7: `services/what_if.py` (inputs, defaults and one-row prediction for the simulator, `lib-what-if`), `services/sample_datasets.py` (bundled synthetic CSVs from `sample_datasets/generate.py`), `services/projects.py` (project deletion), `db/seed.py` (glossary at startup). `split_tabular` stratifies classification and `resolve_problem_type` turns the user's choice into AutoGluon's problem type. Endpoints that touch the DB, files or a model are plain `def` (FastAPI's thread pool), never `async def`. In the frontend, read the level with `AuthService.getUserExpLevel()` inside a template or `computed`, since the user can change it on any page; `TrainingMonitorService` feeds the navbar indicator (call `refresh()` after starting a training); the model card export is `core/utils/model-card-markdown.ts`.
- Styles: `src/_variables.scss` + `src/styles/` partials. Use them instead of hard-coded colours.

## ML correctness rules

- Metrics, ROC, confusion matrix and fairness metrics are computed on the **test** split only, and the UI says which split and how many rows.
- Never let the target, ID columns or anything derived from the test split reach training. Splits are seeded.
- Every training change ships with a test on a tiny dataset; slow AutoGluon runs are marked `@pytest.mark.slow` with a short `time_limit`.
- The leaderboard has test scores for every model: show them, but never pick a model by its test score (that turns the test set into a validation set). AutoGluon picks on validation.

## Conventions

- Python: type hints on new code; Pydantic schemas for every request/response; raise `HTTPException` with a user-facing Spanish message and log the internal detail (never put `str(e)` in a response).
- Angular: standalone components, `lib-` prefix for shared components, typed interfaces in `core/interfaces` (no `any`), unsubscribe with `takeUntilDestroyed`.
- Tests next to code in the frontend (`*.spec.ts`), in `backend/tests/` for the backend. Bug fixes start with a failing test.
- No new dependency without saying why in the commit body; pin exact versions in `requirements.txt`.
- Small commits, Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), work on a branch per milestone.

## Never

- Read or print `.env`, commit datasets, trained models (`backend/user_models/`, `backend/user_datasets/`) or anything under `venv/`, `node_modules/`.
- Hard-code a password, key or connection string: config comes from the environment (`.env` locally).
- Rewrite `main` history. The defended thesis version lives in the old repo (`TFG-AutoML`, tag `v1.0-tfg`), not here.
