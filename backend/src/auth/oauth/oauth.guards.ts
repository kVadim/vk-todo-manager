import { Injectable, Logger, type Type } from '@nestjs/common';
import { AuthGuard, type IAuthGuard } from '@nestjs/passport';
import type { AuthProvider } from '@vk-todo/shared';

// Guard для начала входа и callback. Стандартный AuthGuard на любую ошибку
// бросает 401 и отдаёт JSON, а пользователя нужно вернуть на страницу
// входа. Поэтому при ошибке request.user = null, а контроллер
// перенаправляет на /login?error=oauth_failed (spec 6, пункт 5).
function createOAuthGuard(provider: AuthProvider): Type<IAuthGuard> {
  @Injectable()
  class OAuthGuard extends AuthGuard(provider) {
    private readonly logger = new Logger(`OAuth ${provider}`);

    // err — сбой обмена кода или получения профиля; user === false — отказ
    // пользователя или неверный state, причина тогда в info.
    override handleRequest<TUser>(
      err: unknown,
      user: TUser | false,
      info: unknown,
    ): TUser {
      if (!user) {
        // Только тип и текст ошибки: ни кода, ни токенов, ни ответа
        // провайдера.
        this.logger.warn(`Sign-in failed: ${failureReason(err, info)}`);
      }

      return (user || null) as TUser;
    }
  }

  return OAuthGuard;
}

// Не длиннее этого попадает в лог текст ошибки.
const MAX_REASON_LENGTH = 200;

// Причина для лога. Текст может прийти из адреса callback
// (?error_description=...), его задаёт кто угодно: убираем управляющие
// символы, чтобы нельзя было подделать строки лога, и обрезаем.
function failureReason(err: unknown, info: unknown): string {
  if (err instanceof Error) {
    return `${err.name}: ${sanitize(messageOf(err))}`;
  }

  const message = sanitize(messageOf(info));

  return `rejected: ${message || 'access denied'}`;
}

// У ошибок passport-oauth2 message бывает undefined, хотя по типам это
// строка: TokenError без error_description в ответе провайдера.
function messageOf(value: unknown): string {
  const message =
    typeof value === 'object' && value !== null && 'message' in value
      ? value.message
      : undefined;

  return typeof message === 'string' ? message : '';
}

function sanitize(text: string): string {
  return text.replace(/\p{Cc}/gu, ' ').slice(0, MAX_REASON_LENGTH);
}

export const GoogleAuthGuard = createOAuthGuard('google');
export const GithubAuthGuard = createOAuthGuard('github');
