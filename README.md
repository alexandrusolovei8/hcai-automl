# hcai-automl

[![CI](https://github.com/alexandrusolovei8/hcai-automl/actions/workflows/ci.yml/badge.svg)](https://github.com/alexandrusolovei8/hcai-automl/actions/workflows/ci.yml)

Human-centred AutoML web app: upload a dataset (or pick an OpenML task), describe its columns, train with
AutoGluon, then predict and inspect metrics and SHAP explanations. The interface adapts to the user's experience
level and to how critical the project is.

Started as my bachelor's thesis (Universidad de Cantabria, 2026) and evaluated by three experts with a
human-centred AI heuristic matrix. This repository is the improved version; see [ROADMAP.md](ROADMAP.md).

**Stack:** FastAPI · AutoGluon 1.4 · PostgreSQL · SQLAlchemy · Angular 21 · Angular Material · Chart.js

> Work in progress. Screenshots and a demo video are coming (ROADMAP Portfolio).

## Run with Docker (one command)

Requirements: Docker Desktop (or Docker Engine with Compose v2).

```powershell
Copy-Item .env.example .env
# Edit .env: set POSTGRES_PASSWORD (letters, digits, - and _) and JWT_SECRET_KEY
docker compose up --build
```

Open `http://localhost:8080`. The first build takes a while (AutoGluon and the CPU build of PyTorch, about 3 GB).
PostgreSQL data, trained models and uploaded datasets live in named Docker volumes (`pgdata`, `models`,
`datasets`), so they survive `docker compose down`; `docker compose down -v` deletes them. The API is also on
`http://localhost:8000` (localhost only) for the MCP server.

## Run locally without Docker (Windows, PowerShell)

Requirements: Python 3.10, PostgreSQL, Node.js with npm 11.

### 1. Database

Create a dedicated role and database (not the `postgres` superuser). In `psql -U postgres` (or pgAdmin's Query Tool):

```sql
CREATE ROLE hcai LOGIN;
\password hcai
CREATE DATABASE hcai_automl OWNER hcai;
```

`\password` asks for the password interactively; use the one in your `.env` (`DATABASE_URL`). In pgAdmin, set it in
the role's properties instead. Tables are created and migrated (Alembic) on every backend start.

### 2. Configuration

```powershell
Copy-Item .env.example .env
```

Fill in `DATABASE_URL` and `JWT_SECRET_KEY`. `.env` is git-ignored; never commit it.

### 3. Backend

```powershell
py -3.10 -m venv backend\venv
backend\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements-dev.txt
Set-Location backend
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

API at `http://localhost:8000`, interactive docs at `http://localhost:8000/docs`. Tests: `python -m pytest -m "not slow"`.

### 4. Frontend

```powershell
Set-Location frontend
npm ci
npm start
```

Open `http://localhost:4200`.

## Use it from an AI assistant (MCP)

`mcp-server/` exposes your projects to MCP clients such as Claude Desktop (read-only by default). Create a token in
**Inicio → Acceso para asistentes (MCP)** and follow [mcp-server/README.md](mcp-server/README.md).

## Working with Claude Code

`CLAUDE.md` gives every session the project context. `.claude/settings.json` blocks reading `.env`, asks before
`git push`, and runs two hooks: ruff / ESLint on every edited file, and ruff + fast tests + `tsc` before a turn ends.
