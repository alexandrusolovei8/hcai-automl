# hcai-automl MCP server

Lets an MCP client (Claude Desktop, Claude Code, MCP Inspector) use your AutoML projects: list them, read and
compare experiments, see how the model treats each group, explain a prediction and, only if you allow it, start a
training run. It is a thin client of the REST API: ownership checks and the training-config validation stay in the
backend, so the assistant sees exactly what you see in the web app.

## Tools

| Tool | What it does |
| --- | --- |
| `list_projects` | Your projects, status, problem type, active experiment |
| `list_experiments` | Training runs of a project |
| `get_experiment` | Config, test metrics, top of the leaderboard, most important features |
| `compare_experiments` | 2–3 finished runs side by side, best one, and a warning if they were not evaluated on the same test set |
| `get_group_analysis` | Metric per group of a column (e.g. sex, age band), worst group, demographic parity and equal opportunity |
| `get_training_status` | Status and progress of the latest run |
| `explain_prediction` | SHAP contributions for one row (tabular only) |
| `start_training` | New run with the given config. **Only registered with `HCAI_ALLOW_TRAINING=1`** |

Everything except `start_training` is read-only.

## Setup (Windows)

1. In the web app, go to **Inicio → Acceso para asistentes (MCP)**, create a token and copy it (it is shown once).
2. Create a virtual environment for the server (separate from the backend's):

   ```powershell
   cd mcp-server
   py -3.10 -m venv venv
   .\venv\Scripts\python -m pip install -r requirements.txt
   ```

3. Add it to Claude Desktop (`%APPDATA%\Claude\claude_desktop_config.json`), with the backend running:

   ```json
   {
     "mcpServers": {
       "hcai-automl": {
         "command": "C:\\ruta\\a\\hcai-automl\\mcp-server\\venv\\Scripts\\python.exe",
         "args": ["-m", "hcai_mcp.server"],
         "cwd": "C:\\ruta\\a\\hcai-automl\\mcp-server",
         "env": {
           "HCAI_API_URL": "http://localhost:8000",
           "HCAI_API_TOKEN": "hcai_...",
           "HCAI_ALLOW_TRAINING": "0"
         }
       }
     }
   }
   ```

   The token lives only in this local config file; never commit it. Revoke it in the web app if it leaks.

4. Check it with MCP Inspector: `npx @modelcontextprotocol/inspector venv\Scripts\python -m hcai_mcp.server`
   (set `HCAI_API_TOKEN` in the Inspector's environment panel).

Demo prompt: *"Entrena credit-g con la calidad rápida, compárala con mi último experimento y dime qué grupo trata
peor el modelo."* (needs `HCAI_ALLOW_TRAINING=1`).

## Tests

- `tests/test_server.py` (this venv): which tools are offered, the flag for `start_training`, token header, errors.
- `tests/test_contract.py` (backend venv, it imports the API): every tool against the real routers on a seeded
  in-memory SQLite database, including a revoked token and invalid training configs.

```powershell
.\venv\Scripts\python -m pytest tests\test_server.py
..\backend\venv\Scripts\python -m pytest tests\test_contract.py
```
