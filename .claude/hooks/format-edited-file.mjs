// PostToolUse hook (Edit|Write): format + lint the edited file.
//   backend/**/*.py  -> ruff format, ruff check --fix
//   frontend/**      -> Prettier (only once it is a devDependency), ESLint --fix on .ts/.html
// Exit 0 = clean. Exit 2 = problems remain; stderr is shown to Claude so it fixes them.
// PostToolUse cannot undo the edit; it only reports.
import { readHookInput, runNodeTool, runPython, tail, toProjectRelative } from './lib.mjs';

const SKIP = /(^|\/)(node_modules|venv|\.venv|dist|\.angular|coverage|user_models|user_datasets|__pycache__)\//;
const PRETTIER = /\.(ts|html|scss|css|json|js|mjs)$/;
const ESLINT = /\.(ts|html)$/;

const input = await readHookInput();
const file = toProjectRelative(input.tool_input?.file_path);
if (file === null || SKIP.test(file)) process.exit(0);

const problems = [];

if (file.startsWith('backend/') && file.endsWith('.py')) {
  const rel = file.slice('backend/'.length);
  const format = runPython('ruff', ['format', '--quiet', rel], 30_000);
  // Missing venv / ruff never blocks edits; the Stop hook reports it once per turn.
  if (format.missing) process.exit(0);
  if (!format.ok) problems.push(`ruff format failed on ${file}:\n${tail(format.output)}`);
  else {
    const check = runPython('ruff', ['check', '--fix', '--quiet', rel], 30_000);
    if (!check.ok) problems.push(`ruff check problems remain in ${file} after --fix:\n${tail(check.output)}`);
  }
}

if (file.startsWith('frontend/')) {
  const rel = file.slice('frontend/'.length);
  if (PRETTIER.test(rel)) {
    const prettier = runNodeTool('prettier', ['--write', '--ignore-unknown', '--log-level', 'warn', rel], 30_000);
    // Prettier is not a devDependency yet (ROADMAP M0): skip silently until it is installed.
    if (!prettier.ok && !prettier.missing) problems.push(`Prettier failed on ${file}:\n${tail(prettier.output)}`);
  }
  if (ESLINT.test(rel)) {
    const eslint = runNodeTool('eslint', ['--fix', '--max-warnings', '0', '--no-warn-ignored', rel], 60_000);
    if (!eslint.ok && !eslint.missing) problems.push(`ESLint problems remain in ${file} after --fix:\n${tail(eslint.output)}`);
  }
}

if (problems.length > 0) {
  process.stderr.write(`${problems.join('\n\n')}\n`);
  process.exit(2);
}
process.exit(0);
