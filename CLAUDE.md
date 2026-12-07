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
- Needs `DATABASE_URL` and `JWT_SECRET_KEY` in the repo-root `.env` (`db/database.py` and `auth_utils.py` raise at import without them). Local DB: role `hcai`, database `hcai_automl` (README).

Frontend (from `frontend/`, Angular 21, npm 11.6.2):

- `npm start` (:4200), `npm test` (Vitest via `ng test`), `npm run lint`, `npm run build`

Not set up yet (ROADMAP M0): Docker Compose, CI, Alembic, Prettier as a devDependency. Don't assume they exist.

## Claude Code hooks (`.claude/settings.json`, scripts in `.claude/hooks/`)

- **PostToolUse (Edit|Write):** `ruff format` + `ruff check --fix` on edited `backend/**/*.py`; Prettier (once installed) + `eslint --fix` on edited frontend files. Remaining errors come back as exit 2 and must be fixed.
- **Stop:** on uncommitted changes, `ruff check` + `pytest -m "not slow"` (backend) and `tsc --noEmit` for app and spec configs (frontend). Blocks once on failure; on the automatic retry it only warns (`stop_hook_active`). Skips when nothing changed since the last green run (cache in `.claude/cache/`). Missing venv or `node_modules` only warns.
- Slow AutoGluon tests and `ng test` are not in the hooks (minutes); CI runs them.
- Hooks are Node scripts run without a shell (Windows/Linux parity); Python runs from `backend/venv`.

## Architecture

```
Angular (pages/, shared/components/, core/services) ──HTTP + cookie JWT──► FastAPI routers
routers/ ──► services/ ──► AutoGluon (TabularPredictor / TimeSeriesPredictor), OpenML, SHAP
   │             └──► files: backend/user_datasets/ (uploads), backend/user_models/project_<id>/ (model + metrics JSON)
   └──► db/ (SQLAlchemy, PostgreSQL; tables created by create_all at startup)
```

- `backend/routers/`: `dataset.py` (upload, OpenML columns, save configuration, start training, status), `prediction.py` (ready models, metrics, best model, feature importance, batch predict, SHAP explain, data dictionary), `auth.py`, `glossary.py`.
- `backend/services/`: `dataset_training.py` runs training as a FastAPI `BackgroundTask` in the same process (status `PENDING → TRAINING → READY | FAILED`); `metrics_calculator.py` writes metrics / ROC / feature importance as JSON next to the model; `model_cache.py` keeps loaded predictors in a module-level dict; `shap_service.py`, `timeseries_service.py`, `dataset_loader.py` (files + OpenML).
- `backend/schemas/`: Pydantic request/response models and enums (`ProblemTypeEnum`, `ProjectStatus`, `CriticalityEnum`).
- Auth: JWT in an httpOnly cookie `session_token`; `get_current_user` dependency.
- `frontend/src/app/`: `pages/` (dataset-config = training flow, prediction, login, register-user, home), `shared/components/` (`lib-*` reusable components, `charts/` with Chart.js via ng2-charts), `core/` (services, guards, interfaces). Mappers convert API shapes to view models.
- Styles: `src/_variables.scss` + `src/styles/` partials. Use them instead of hard-coded colours.

## Known issues (fix per ROADMAP M0–M1, don't build on them)

- Projects have no owner: `ProjectContext` lacks `user_id`, `/ready-models` returns every user's projects, `/{project_id}/…` endpoints don't check ownership. Any new endpoint must take the project through an ownership check once it exists.
- `/dataset/get-columns` is unauthenticated and has no size limit.
- ROC points are subsampled with `fpr[::step]`, which drops the first vertical points.
- Training parameters are constants in `dataset_training.py` (`TABULAR_TIME_LIMIT`, `presets="medium_quality"`, `test_size=0.2`, `random_state=42`); the leaderboard isn't saved.

## ML correctness rules

- Metrics, ROC, confusion matrix and fairness metrics are computed on the **test** split only, and the UI says which split and how many rows.
- Never let the target, ID columns or anything derived from the test split reach training. Splits are seeded.
- Every training change ships with a test on a tiny dataset; slow AutoGluon runs are marked `@pytest.mark.slow` with a short `time_limit`.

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
