# HCAI AutoML

[![CI](https://github.com/alexandrusolovei8/hcai-automl/actions/workflows/ci.yml/badge.svg)](https://github.com/alexandrusolovei8/hcai-automl/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**English** · [Guía en español](#guía-en-español)

Human-centred AutoML web app. Upload a table, or start from a bundled example, and it trains the models, checks
whether they treat every group alike, and explains each prediction in words. How much the interface shows depends on
the user's expertise and on how critical the project is.

It started as my bachelor's thesis (Universidad de Cantabria, 2026), which three experts evaluated with a human-centred
AI heuristic matrix. This repository is the improved version; [ROADMAP.md](ROADMAP.md) links the changes to the findings
behind them. The interface is in Spanish.

**Stack:** FastAPI · AutoGluon 1.4 · SHAP · PostgreSQL · SQLAlchemy / Alembic · Angular 21 · Angular Material · Chart.js · Docker

## What it does

- **Three expertise levels.** A short quiz at sign-up picks one (Bajo, Medio, Alto); the account menu switches it at any
  time, and the screens change at once.
- **What-if simulator.** Edit one row and the prediction updates, with its SHAP explanation as a sentence and a chart.
  When the explanation would be slow, it says how long it takes and waits for a click.
- **One-click examples.** Three synthetic datasets (credit risk, house prices, weekly sales) cover classification,
  regression and time series, with the training form already filled in.
- **Fairness.** Test metrics per group, demographic parity and equal opportunity differences, and the worst-served group.
- **Experiments.** Every run keeps its configuration, seed and leaderboard. Compare two or three side by side and choose
  which one answers predictions.
- **Model card.** Download intended use, test metrics, group analysis and limitations as Markdown.
- **MCP server.** An AI assistant can read and compare your experiments. It is read-only unless you allow training.

## Architecture

```mermaid
flowchart LR
    user(["Browser"])
    agent(["MCP client<br/>(e.g. Claude Desktop)"])
    mcp["MCP server<br/>mcp-server/"]

    subgraph compose["docker compose"]
        web["nginx + Angular 21<br/>frontend/"]
        api["FastAPI routers<br/>ownership checks"]
        services["services/<br/>training, SHAP, fairness, what-if"]
        automl["AutoGluon<br/>tabular + time series"]
        db[("PostgreSQL<br/>users, projects, experiments")]
        files[("Volumes<br/>uploads, trained models")]
    end

    openml["OpenML"]

    user -->|"HTTP + session cookie"| web
    web -->|"/api"| api
    agent -->|"stdio"| mcp
    mcp -->|"HTTP + personal token"| api
    api --> services
    api --> db
    services --> db
    services --> automl
    services --> files
    automl --> files
    services -->|"download a task"| openml
```

Some decisions behind it:

- **Test data stays out of training.** Splits are seeded, and stratified for classification. The final model is picked on
  validation; test scores are shown but never used to choose.
- **One ownership check.** Every project route goes through the same dependency, and a test fails if a new route skips it.
- **The MCP server is an API client.** It never touches the database, so it gets the same permissions and validation as
  the web app.

## Quick start

Requirements: Docker Desktop, or Docker Engine with Compose v2.

```bash
cp .env.example .env      # then set POSTGRES_PASSWORD and JWT_SECRET_KEY
docker compose up --build
```

Open `http://localhost:8080`, create an account and choose **Probar con un ejemplo**. The first build downloads
AutoGluon and the CPU build of PyTorch, so it takes a while. To run it without Docker, see the
[Spanish guide](#sin-docker-windows-powershell); the commands need no translation.

## Tests

| Part | Command | From |
| --- | --- | --- |
| Backend, fast | `python -m pytest -m "not slow"` | `backend/` |
| Backend, trains real models | `python -m pytest -m slow` | `backend/` |
| Frontend | `npm run lint`, `npx ng test --watch=false`, `npm run build` | `frontend/` |
| MCP server | see [mcp-server/README.md](mcp-server/README.md#tests) | `mcp-server/` |

CI runs all of them plus the Docker build. [docs/benchmarks.md](docs/benchmarks.md) has the results of a small fixed
benchmark, run again after each change to training.

## Limitations

- Training runs in the API process, one at a time per project. A restart stops it and marks the run as failed.
- The explanations describe what the model looks at. They do not show what causes the outcome.
- The group analysis helps you find problems. It does not certify that a model is fair.

---

## Guía en español

Aplicación web de AutoML centrada en las personas: subes una tabla, entrenas modelos, compruebas si tratan igual a todos
los grupos y entiendes cada predicción. Nació como Trabajo de Fin de Grado (Universidad de Cantabria, 2026).

### Con Docker

Necesitas Docker Desktop, o Docker Engine con Compose v2.

```powershell
Copy-Item .env.example .env
# Edita .env: POSTGRES_PASSWORD (letras, números, - y _) y JWT_SECRET_KEY
docker compose up --build
```

Abre `http://localhost:8080`. La primera vez tarda, porque descarga AutoGluon y PyTorch para CPU.

Los datos se guardan en volúmenes de Docker (`pgdata`, `models`, `datasets`, `openml-cache`) y sobreviven a
`docker compose down`. **`docker compose down -v` los borra.** La API también queda en `http://localhost:8000`, solo
desde tu equipo, para el servidor MCP.

### Primeros pasos

1. **Crea una cuenta.** Seis preguntas deciden tu nivel. Puedes cambiarlo en el menú de tu cuenta.
2. **Elige los datos.** En *Nuevo entrenamiento*, pulsa un ejemplo, sube un archivo o usa una tarea de OpenML.
3. **Entrena.** Puedes cambiar de página: el menú avisa mientras haya un entrenamiento en marcha.
4. **Revisa los resultados.** Mira las métricas en test y el análisis por grupos.
5. **Predice.** En *Predecir*, simula un caso y cambia sus valores, o sube un archivo con muchas filas.
6. **Descarga la ficha del modelo** para guardarla o compartirla.

| Ejemplo | Problema | Filas | Para probar |
| --- | --- | --- | --- |
| Riesgo de crédito | Clasificación | 1.000 | El análisis por sexo y edad |
| Precio de viviendas | Regresión | 900 | El simulador «¿y si…?» |
| Ventas semanales | Serie temporal | 416 | La previsión con intervalo del 80 % |

Los tres son datos ficticios, generados por
[`backend/sample_datasets/generate.py`](backend/sample_datasets/generate.py).

### Sin Docker (Windows, PowerShell)

Necesitas Python 3.10, PostgreSQL y Node.js con npm 11. AutoGluon 1.4 no funciona con las versiones más recientes de
Python, así que crea el entorno con la 3.10.

**1. Base de datos.** Crea un rol y una base de datos propios (no uses el superusuario `postgres`). En
`psql -U postgres`:

```sql
CREATE ROLE hcai LOGIN;
\password hcai
CREATE DATABASE hcai_automl OWNER hcai;
```

`\password` pide la contraseña sin mostrarla. En pgAdmin, ponla en las propiedades del rol. Las tablas se crean y se
actualizan solas cada vez que arranca el backend.

**2. Configuración.** Copia el ejemplo y rellena `DATABASE_URL` y `JWT_SECRET_KEY`. Git ignora `.env`; no lo subas nunca.

```powershell
Copy-Item .env.example .env
```

**3. Backend.** API en `http://localhost:8000`, documentación interactiva en `http://localhost:8000/docs`.

```powershell
py -3.10 -m venv backend\venv
backend\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements-dev.txt
Set-Location backend
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

**4. Frontend.** En otra terminal; después abre `http://localhost:4200`.

```powershell
Set-Location frontend
npm ci
npm start
```

### Opciones de `.env`

| Variable | Para qué sirve | Por defecto |
| --- | --- | --- |
| `DATABASE_URL` | Conexión a PostgreSQL (sin Docker) | obligatoria |
| `POSTGRES_PASSWORD` | Contraseña de la base de datos (con Docker) | obligatoria |
| `JWT_SECRET_KEY` | Firma de las sesiones: un texto largo y aleatorio | obligatoria |
| `COOKIE_SECURE` | Ponla en `true` si sirves la aplicación por HTTPS | `false` |
| `CORS_ORIGINS` | Orígenes que pueden llamar a la API (sin Docker) | `http://localhost:4200` |
| `MAX_UPLOAD_MB` | Tamaño máximo de un archivo subido | `500` |
| `MODEL_CACHE_SIZE` | Modelos entrenados que se guardan en memoria | `4` |

### Desde un asistente de IA (MCP)

Crea un token en **Inicio → Acceso para asistentes (MCP)** y sigue [mcp-server/README.md](mcp-server/README.md).

---

## Working with Claude Code

`CLAUDE.md` gives every session the project context. `.claude/settings.json` blocks reading `.env`, asks before
`git push`, and runs two hooks: ruff / ESLint on every edited file, and ruff + fast tests + `tsc` before a turn ends.

## License

[MIT](LICENSE)
