import type { ConfigService } from '@nestjs/config';
import type { AuthProvider } from '@vk-todo/shared';
import type { CookieOptions } from 'express';

// Cookie сессии (spec 6).
export const SESSION_COOKIE = 'todo_session';

// Cookie состояния входа (spec 6, пункт 2): своя у каждого провайдера и
// нужна только эндпоинтам входа. Ставит её хранилище state
// (oauth/cookie-state-store.ts), удаляет контроллер на callback.
export const STATE_COOKIE_PATH = '/api/auth';

export function stateCookieName(provider: AuthProvider): string {
  return `todo_oauth_${provider}`;
}

// Общие флаги cookie входа и сессии (spec 6). Lax, а не Strict: при Strict
// cookie состояния не придёт на callback после перехода с сайта провайдера.
// Secure — только в production: локально приложение работает по http.
export function authCookieOptions(
  config: ConfigService,
  path: string,
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.get<string>('NODE_ENV') === 'production',
    path,
  };
}
