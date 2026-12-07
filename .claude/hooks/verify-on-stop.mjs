// Stop hook: before Claude finishes a turn, check the uncommitted changes.
//   backend .py changed  -> ruff check on those files + pytest -m "not slow" (the fast suite)
//   frontend .ts changed -> tsc --noEmit for app and spec configs
// Slow AutoGluon tests and the Angular test runner stay in CI: they take minutes.
//
// Loop safety (see https://code.claude.com/docs/en/hooks#stop):
// - Nothing relevant changed since the last green run -> exit immediately (cheap on chat-only turns).
// - First failure -> {"decision":"block"} so Claude keeps working and fixes it.
// - If stop_hook_active is true (Claude is already continuing because of this hook) we still check,
//   but never block again: on failure we only warn the user (systemMessage). Max one forced retry.
// - Missing tools (no venv, no node_modules) are reported as a warning, never block.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { git, projectDir, readHookInput, runNodeTool, runPython, tail } from './lib.mjs';

const BACKEND_PY = /^backend\/.*\.py$/;
const BACKEND_CONFIG = /^backend\/(pyproject\.toml|requirements(-dev)?\.txt)$/;
const FRONTEND_TS = /^frontend\/src\/.*\.ts$/;
const FRONTEND_CONFIG = /^frontend\/(package(-lock)?\.json|tsconfig(\.\w+)?\.json)$/;
const STATE_FILE = path.join(projectDir, '.claude/cache/last-green.txt');

const input = await readHookInput();
const alreadyContinuing = input.stop_hook_active === true;

// Uncommitted changes = tracked diffs vs HEAD + untracked files (respects .gitignore).
const changed = [
  ...git(['diff', '--name-only', 'HEAD']).split('\n'),
  ...git(['ls-files', '--others', '--exclude-standard']).split('\n'),
]
  .map((f) => f.trim())
  .filter((f) => f !== '' && [BACKEND_PY, BACKEND_CONFIG, FRONTEND_TS, FRONTEND_CONFIG].some((re) => re.test(f)));

if (changed.length === 0) process.exit(0);

// Fingerprint of the changed files (path + mtime + size). Same as the last green run -> skip.
const fingerprint = createHash('sha256')
  .update(
    changed
      .sort()
      .map((f) => {
        try {
          const s = statSync(path.join(projectDir, f));
          return `${f}:${s.mtimeMs}:${s.size}`;
        } catch {
          return `${f}:deleted`;
        }
      })
      .join('\n'),
  )
  .digest('hex');

let lastGreen = '';
try {
  lastGreen = readFileSync(STATE_FILE, 'utf8').trim();
} catch {
  // first run
}
if (lastGreen === fingerprint) process.exit(0);

const failures = [];
const missing = [];
const record = (label, result) => {
  if (result.missing) {
    if (!missing.includes(result.output)) missing.push(result.output);
  }
  else if (!result.ok) failures.push(`${label} failed:\n${tail(result.output)}`);
};

const pyFiles = changed
  .filter((f) => BACKEND_PY.test(f) && existsSync(path.join(projectDir, f)))
  .map((f) => f.slice('backend/'.length));
if (pyFiles.length > 0 || changed.some((f) => BACKEND_CONFIG.test(f))) {
  if (pyFiles.length > 0) record('ruff check', runPython('ruff', ['check', ...pyFiles], 60_000));
  record('pytest -m "not slow"', runPython('pytest', ['-m', 'not slow', '-q', '--no-header'], 150_000));
}

if (changed.some((f) => FRONTEND_TS.test(f) || FRONTEND_CONFIG.test(f))) {
  record('tsc (app)', runNodeTool('tsc', ['-p', 'tsconfig.app.json', '--noEmit', '--pretty', 'false'], 90_000));
  record('tsc (spec)', runNodeTool('tsc', ['-p', 'tsconfig.spec.json', '--noEmit', '--pretty', 'false'], 90_000));
}

if (failures.length === 0 && missing.length === 0) {
  mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  writeFileSync(STATE_FILE, fingerprint);
  process.exit(0);
}

if (failures.length === 0 || alreadyContinuing) {
  // Missing tools only, or second failure in a row: hand control back with a visible warning.
  const parts = [...failures, ...missing.map((m) => `Skipped: ${m}`)].join('\n\n');
  const title = failures.length === 0 ? 'Stop hook: some checks could not run.' : 'Stop hook: checks still failing after one automatic retry.';
  process.stdout.write(JSON.stringify({ systemMessage: `${title}\n${tail(parts, 1500)}` }));
  process.exit(0);
}

process.stdout.write(
  JSON.stringify({
    decision: 'block',
    reason: `Checks failed for uncommitted changes. Fix them before finishing.\n\n${failures.join('\n\n')}`,
  }),
);
process.exit(0);
