import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/test-database.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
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
      AUTH_TEST_LOGIN: 'false',
    },
    fileParallelism: false,
  },
});
