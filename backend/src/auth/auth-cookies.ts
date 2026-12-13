import type { ConfigService } from '@nestjs/config';
import type { AuthProvider } from '@vk-todo/shared';
import type { CookieOptions } from 'express';

export const SESSION_COOKIE = 'todo_session';

export const STATE_COOKIE_PATH = '/api/auth';

export function stateCookieName(provider: AuthProvider): string {
  return `todo_oauth_${provider}`;
}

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
