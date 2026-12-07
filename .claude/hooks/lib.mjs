// Shared helpers for Claude Code hooks. Plain Node (no deps) so hooks run the same on Windows and Linux.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const projectDir = path.resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
export const backendDir = path.join(projectDir, 'backend');
export const frontendDir = path.join(projectDir, 'frontend');

/** Reads the hook input JSON from stdin. Returns {} if stdin is empty or not JSON. */
export async function readHookInput() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

/** Project-relative path with forward slashes, or null if the file is outside the project. */
export function toProjectRelative(filePath) {
  if (typeof filePath !== 'string' || filePath === '') return null;
  const rel = path.relative(projectDir, path.resolve(projectDir, filePath));
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}

function run(command, args, cwd, timeoutMs) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', PYTHONIOENCODING: 'utf-8' },
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  if (result.error?.code === 'ETIMEDOUT') {
    return { ok: false, missing: false, output: `${path.basename(command)} timed out after ${timeoutMs} ms` };
  }
  if (result.error) return { ok: false, missing: false, output: String(result.error) };
  return { ok: result.status === 0, missing: false, output };
}

/** Python of the backend venv (backend/venv), Windows or Linux layout. */
function venvPython() {
  const candidates = [
    path.join(backendDir, 'venv', 'Scripts', 'python.exe'),
    path.join(backendDir, 'venv', 'bin', 'python'),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

/**
 * Runs `python -m <module> ...args` with the backend venv, cwd = backend/.
 * Returns { ok, missing, output }. Never throws.
 */
export function runPython(module, args, timeoutMs) {
  const python = venvPython();
  if (python === null) {
    return { ok: false, missing: true, output: 'backend venv not found (create backend/venv, see README)' };
  }
  const probe = run(python, ['-c', `import ${module}`], backendDir, 20_000);
  if (!probe.ok) {
    return {
      ok: false,
      missing: true,
      output: `${module} is not installed in backend/venv (pip install -r backend/requirements-dev.txt)`,
    };
  }
  return run(python, ['-m', module, ...args], backendDir, timeoutMs);
}

const NODE_BINS = {
  eslint: 'node_modules/eslint/bin/eslint.js',
  prettier: 'node_modules/prettier/bin/prettier.cjs',
  tsc: 'node_modules/typescript/bin/tsc',
};

/** Runs a frontend dev tool with the current Node binary (no shell, no .cmd shims), cwd = frontend/. */
export function runNodeTool(tool, args, timeoutMs) {
  const bin = path.join(frontendDir, NODE_BINS[tool]);
  if (!existsSync(bin)) {
    return { ok: false, missing: true, output: `${tool} not installed (run npm ci in frontend/)` };
  }
  return run(process.execPath, [bin, ...args], frontendDir, timeoutMs);
}

/** Runs git and returns trimmed stdout ('' on failure or outside a repo). */
export function git(args) {
  const result = spawnSync('git', args, { cwd: projectDir, encoding: 'utf8', timeout: 10_000 });
  return result.status === 0 ? result.stdout.trim() : '';
}

/** Keeps the tail of long tool output so hook messages stay readable. */
export function tail(text, maxChars = 4000) {
  return text.length <= maxChars ? text : `…(truncated)\n${text.slice(-maxChars)}`;
}
