// Тестовый вход регистрируется, только если AUTH_TEST_LOGIN=true и
// приложение запущено не в production (spec 6). Иначе маршрута нет — 404.
export function isTestLoginEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.AUTH_TEST_LOGIN === 'true' && env.NODE_ENV !== 'production';
}
