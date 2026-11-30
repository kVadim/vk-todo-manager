// SessionStart hook: prints the current part of docs/implementation-plan.md
// (the first section with unchecked steps) so a new session knows where
// the work stopped. Claude Code adds this output to the session context.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const projectDir = path.resolve(
  process.env.CLAUDE_PROJECT_DIR ?? process.cwd(),
);
const planFile = path.join(projectDir, 'docs', 'implementation-plan.md');

const isStep = (line) => /^- \[[ x]\] /.test(line);
const isOpenStep = (line) => line.startsWith('- [ ] ');

// Делит строки на части по заголовкам с данным префиксом ('## ' или
// '### '). Строки до первого заголовка возвращаются отдельно как intro.
function splitByHeading(lines, prefix) {
  const intro = [];
  const parts = [];
  for (const line of lines) {
    if (line.startsWith(prefix)) {
      parts.push({ heading: line, body: [] });
    } else if (parts.length > 0) {
      parts.at(-1).body.push(line);
    } else {
      intro.push(line);
    }
  }
  return { intro, parts };
}

// Заголовок, счётчик и невыполненные шаги одной части плана.
function describe(heading, body) {
  const steps = body.filter(isStep);
  const open = steps.filter(isOpenStep);
  return [
    heading,
    `Done ${steps.length - open.length} of ${steps.length} steps. Remaining:`,
    ...open,
  ];
}

function buildContext(text) {
  const lines = text.split(/\r?\n/);
  const { parts: sections } = splitByHeading(lines, '## ');
  const current = sections.find((section) => section.body.some(isOpenStep));
  if (!current) {
    return 'All steps in docs/implementation-plan.md are checked.';
  }

  const header =
    'Current part of docs/implementation-plan.md (SessionStart hook). ' +
    'Work on the first remaining step only (CLAUDE.md, Workflow).';
  const { intro, parts: subsections } = splitByHeading(current.body, '### ');

  // Раздел без подразделов (например, 6): выводим его целиком.
  if (subsections.length === 0) {
    return [header, '', ...describe(current.heading, current.body)].join('\n');
  }

  // Раздел с подразделами (например, 7 с F1–F5): заголовок раздела, его
  // вводный текст и только первый подраздел с невыполненными шагами.
  const subsection = subsections.find((part) => part.body.some(isOpenStep));
  // Невыполненные шаги только под заголовком раздела, до подразделов.
  if (!subsection) {
    return [header, '', ...describe(current.heading, intro)].join('\n');
  }
  const introText = intro
    .filter((line) => line.trim() !== '' && !isStep(line))
    .slice(0, 5);
  return [
    header,
    '',
    current.heading,
    ...introText,
    '',
    ...describe(subsection.heading, subsection.body),
  ].join('\n');
}

try {
  console.log(buildContext(readFileSync(planFile, 'utf8')));
} catch {
  // Нет файла плана — просто ничего не добавляем в контекст.
}
process.exit(0);
