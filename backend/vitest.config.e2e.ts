import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/test-database.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // Перед запуском тестовая база пересоздаётся из миграций (spec 10.3).
    globalSetup: ['./test/global-setup.ts'],
    // Переменные из окружения важнее .env: тесты работают с test.db, а не
    // с dev.db, и не зависят от .env разработчика.
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      FRONTEND_URL: 'http://localhost:4200',
      PORT: '3000',
    },
    // Все e2e-файлы работают с одной базой — запускаем их по очереди.
    fileParallelism: false,
  },
});
