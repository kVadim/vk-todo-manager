import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEST_DATABASE_FILE, TEST_DATABASE_URL } from './test-database.js';

const backendDir = fileURLToPath(new URL('..', import.meta.url));

// Запускается один раз перед всеми e2e-тестами: удаляет тестовую базу от
// прошлого запуска и создаёт её заново из миграций (spec 10.3).
// dev.db при этом не трогается.
export default function setup(): void {
  // У SQLite рядом с базой могут остаться журналы — удаляем и их.
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    rmSync(path.join(backendDir, TEST_DATABASE_FILE + suffix), {
      force: true,
    });
  }

  // DATABASE_URL из окружения важнее значения из .env: dotenv в
  // prisma7.config.ts уже заданные переменные не перезаписывает.
  execSync('npx prisma migrate deploy', {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
  });
}
