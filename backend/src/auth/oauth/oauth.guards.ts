import { Injectable, Logger, type Type } from '@nestjs/common';
import { AuthGuard, type IAuthGuard } from '@nestjs/passport';
import type { AuthProvider } from '@vk-todo/shared';

function createOAuthGuard(provider: AuthProvider): Type<IAuthGuard> {
  @Injectable()
  class OAuthGuard extends AuthGuard(provider) {
    private readonly logger = new Logger(`OAuth ${provider}`);

    override handleRequest<TUser>(
      err: unknown,
      user: TUser | false,
      info: unknown,
    ): TUser {
      if (!user) {
        this.logger.warn(`Sign-in failed: ${failureReason(err, info)}`);
      }

      return (user || null) as TUser;
    }
  }

  return OAuthGuard;
}

const MAX_REASON_LENGTH = 200;

function failureReason(err: unknown, info: unknown): string {
  if (err instanceof Error) {
    return `${err.name}: ${sanitize(messageOf(err))}`;
  }

  const message = sanitize(messageOf(info));

  return `rejected: ${message || 'access denied'}`;
}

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
