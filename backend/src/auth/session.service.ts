import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Response } from 'express';
import type { User } from '../generated/prisma/client.js';
import { UsersService } from '../users/users.service.js';
import { authCookieOptions, SESSION_COOKIE } from './auth-cookies.js';

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

interface SessionClaims {
  userId: number;
  issuedAt: number;
}

@Injectable()
export class SessionService {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    config: ConfigService,
  ) {
    this.cookieOptions = authCookieOptions(config, '/');
  }

  async issue(response: Response, userId: number): Promise<void> {
    const token = await this.jwt.signAsync(
      { sub: userId },
      { expiresIn: SESSION_TTL_SECONDS },
    );

    response.cookie(SESSION_COOKIE, token, {
      ...this.cookieOptions,
      maxAge: SESSION_TTL_SECONDS * 1000,
    });
  }

  clear(response: Response): void {
    response.clearCookie(SESSION_COOKIE, this.cookieOptions);
  }

  async authenticate(token: unknown): Promise<User | null> {
    const claims = await this.readClaims(token);
    if (!claims) {
      return null;
    }

    const user = await this.users.findById(claims.userId);
    if (!user) {
      return null;
    }

    const createdAt = Math.floor(user.createdAt.getTime() / 1000);

    return claims.issuedAt >= createdAt ? user : null;
  }

  private async readClaims(token: unknown): Promise<SessionClaims | null> {
    if (typeof token !== 'string' || token === '') {
      return null;
    }

    try {
      const { sub, iat } = await this.jwt.verifyAsync<{
        sub?: unknown;
        iat?: unknown;
      }>(token);

      return isPositiveInteger(sub) && typeof iat === 'number'
        ? { userId: sub, issuedAt: iat }
        : null;
    } catch {
      return null;
    }
  }
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
