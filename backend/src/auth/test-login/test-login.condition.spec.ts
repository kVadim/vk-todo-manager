import { isTestLoginEnabled } from './test-login.condition.js';

// Тестовый вход включается только при AUTH_TEST_LOGIN=true вне production.
describe('isTestLoginEnabled', () => {
  it.each([
    ['true', undefined, true],
    ['true', 'development', true],
    ['true', 'test', true],
    ['true', 'production', false],
    ['false', undefined, false],
    ['false', 'development', false],
    ['false', 'production', false],
    [undefined, undefined, false],
    [undefined, 'production', false],
    ['TRUE', undefined, false],
    ['1', undefined, false],
  ])('AUTH_TEST_LOGIN=%s NODE_ENV=%s gives %s', (flag, nodeEnv, expected) => {
    const env = {
      AUTH_TEST_LOGIN: flag,
      NODE_ENV: nodeEnv,
    } as NodeJS.ProcessEnv;

    expect(isTestLoginEnabled(env)).toBe(expected);
  });
});
