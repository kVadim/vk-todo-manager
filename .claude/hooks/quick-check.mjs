// Stop hook: when code has changed, runs `npm run lint` and
// `npm run typecheck`. On failure prints the errors to stderr and exits
// with code 2, so Claude keeps working until they are fixed.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectDir = path.resolve(
  process.env.CLAUDE_PROJECT_DIR ?? process.cwd(),
);
const sha1 = (text) => createHash('sha1').update(text).digest('hex');

const cacheFile = path.join(
  os.tmpdir(),
  `claude-quick-check-${sha1(projectDir).slice(0, 12)}.txt`,
);

async function readInput() {
  let raw = '';
  for await (const chunk of process.stdin) {
    raw += chunk;
  }
  return JSON.parse(raw || '{}');
}

function changedFiles() {
  const output = execFileSync(
    'git',
    ['status', '--porcelain=v1', '-z', '--untracked-files=all'],
    { cwd: projectDir, encoding: 'utf8' },
  );
  const entries = output.split('\0').filter(Boolean);
  const files = [];
  for (let i = 0; i < entries.length; i++) {
    const status = entries[i].slice(0, 2);
    files.push(entries[i].slice(3));
    if (status.includes('R') || status.includes('C')) {
      i++;
    }
  }
  return files;
}

function affectsChecks(file) {
  return (
    !file.endsWith('.md') &&
    !file.startsWith('docs/') &&
    !file.startsWith('.claude/')
  );
}

function fingerprintOf(files) {
  const parts = [...files].sort().map((file) => {
    try {
      const stat = statSync(path.join(projectDir, file));
      return `${file}:${stat.mtimeMs}:${stat.size}`;
    } catch {
      return `${file}:deleted`;
    }
  });
  return sha1(parts.join('\n'));
}

function readCache() {
  try {
    return readFileSync(cacheFile, 'utf8');
  } catch {
    return '';
  }
}

function runScript(script) {
  return new Promise((resolve) => {
    const child = spawn('npm', ['run', script], {
      cwd: projectDir,
      shell: true,
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => resolve({ script, code, output }));
  });
}

function errorTail(output, maxLines = 40) {
  const lines = output
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split(/\r?\n/)
    .filter(
      (line) =>
        line.trim() !== '' &&
        !line.startsWith('npm error') &&
        !line.startsWith('npm notice') &&
        !line.startsWith('> '),
    );
  return lines.slice(-maxLines).join('\n');
}

try {
  const input = await readInput();

  if (input.stop_hook_active) {
    process.exit(0);
  }

  const files = changedFiles().filter(affectsChecks);
  if (files.length === 0) {
    process.exit(0);
  }

  const fingerprint = fingerprintOf(files);
  if (readCache() === fingerprint) {
    process.exit(0);
  }

  const results = await Promise.all([
    runScript('lint'),
    runScript('typecheck'),
  ]);
  const failed = results.filter((result) => result.code !== 0);

  if (failed.length === 0) {
    writeFileSync(cacheFile, fingerprint);
    process.exit(0);
  }

  const report = failed
    .map((result) => `npm run ${result.script} failed:\n${errorTail(result.output)}`)
    .join('\n\n');
  process.stderr.write(
    `${report}\n\nFix these errors before finishing the response.\n`,
  );
  process.exit(2);
} catch {
  process.exit(0);
}
