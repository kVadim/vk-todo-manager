// PostToolUse hook (Edit|Write): formats the edited file with Prettier.
// Never blocks: any problem (no node_modules, a syntax error mid-edit)
// just leaves the file as it is.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Читаем JSON события из stdin: путь к файлу — в tool_input.file_path.
async function readInput() {
  let raw = '';
  for await (const chunk of process.stdin) {
    raw += chunk;
  }
  return JSON.parse(raw || '{}');
}

// Форматирует один файл, если он в проекте и Prettier его не пропускает.
async function formatFile(filePath) {
  const projectDir = path.resolve(
    process.env.CLAUDE_PROJECT_DIR ?? process.cwd(),
  );
  const file = path.resolve(filePath);
  const relative = path.relative(projectDir, file);

  // Файлы вне проекта (например, scratchpad) не трогаем.
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return;
  }

  // Prettier из node_modules проекта; до npm install его нет — выходим.
  const prettier = await import('prettier');

  // Те же исключения, что у `prettier --check .`: .gitignore и
  // .prettierignore (Markdown, .claude/, dist, сгенерированный клиент).
  const info = await prettier.getFileInfo(file, {
    ignorePath: [
      path.join(projectDir, '.gitignore'),
      path.join(projectDir, '.prettierignore'),
    ],
  });
  if (info.ignored || !info.inferredParser) {
    return;
  }

  const source = await readFile(file, 'utf8');
  const options = await prettier.resolveConfig(file);
  const formatted = await prettier.format(source, {
    ...options,
    filepath: file,
  });

  // Пишем, только если что-то изменилось: лишняя запись сбивает отметку
  // времени файла.
  if (formatted !== source) {
    await writeFile(file, formatted);
  }
}

try {
  const input = await readInput();
  const filePath = input.tool_input?.file_path;
  if (filePath) {
    await formatFile(filePath);
  }
} catch {
  // Ошибка форматирования не должна мешать работе: линт её покажет.
}
process.exit(0);
