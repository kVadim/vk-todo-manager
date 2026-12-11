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
    // Ключи провайдеров ненастоящие: тесты не ходят к Google и GitHub, их
    // ответы подменяет nock (spec 10.3).
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      FRONTEND_URL: 'http://localhost:4200',
      PORT: '3000',
      JWT_SECRET: 'e2e-test-jwt-secret-0123456789abcdef',
      GOOGLE_CLIENT_ID: 'e2e-google-client-id',
      GOOGLE_CLIENT_SECRET: 'e2e-google-client-secret',
      GOOGLE_CALLBACK_URL: 'http://localhost:4200/api/auth/google/callback',
      GITHUB_CLIENT_ID: 'e2e-github-client-id',
      GITHUB_CLIENT_SECRET: 'e2e-github-client-secret',
      GITHUB_CALLBACK_URL: 'http://localhost:4200/api/auth/github/callback',
      // Тестовый вход выключен; файл, который его проверяет, включает флаг
      // сам до импорта AppModule.
      AUTH_TEST_LOGIN: 'false',
    },
    // Все e2e-файлы работают с одной базой — запускаем их по очереди.
    fileParallelism: false,
  },
});
