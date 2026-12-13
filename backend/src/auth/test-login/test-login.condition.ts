export function isTestLoginEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.AUTH_TEST_LOGIN === 'true' && env.NODE_ENV !== 'production';
}
