import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Response } from 'express';
import type { User } from '../generated/prisma/client.js';
import { UsersService } from '../users/users.service.js';
import { authCookieOptions, SESSION_COOKIE } from './auth-cookies.js';

// Срок сессии — 7 дней и у JWT, и у cookie (spec 6).
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

// Проверенные поля JWT сессии.
interface SessionClaims {
  userId: number;
  // iat — когда выпущен JWT, в секундах.
  issuedAt: number;
}

// Сессия — JWT { sub: userId } в HttpOnly-cookie todo_session, серверных
// сессий нет (spec 4, решение 3). Сервис нужен входу, guard'у и в F5
// WebSocket-gateway для проверки cookie при подключении.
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

  // Подписывает JWT и ставит cookie сессии в ответ.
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

  // Удаляет cookie: атрибуты должны совпадать с теми, с которыми её ставили.
  clear(response: Response): void {
    response.clearCookie(SESSION_COOKIE, this.cookieOptions);
  }

  // Пользователь по значению cookie сессии или null (spec 7.1). Одна
  // проверка для guard'а и для WebSocket (F5), чтобы они не разошлись.
  async authenticate(token: unknown): Promise<User | null> {
    const claims = await this.readClaims(token);
    if (!claims) {
      return null;
    }

    const user = await this.users.findById(claims.userId);
    if (!user) {
      return null;
    }

    // JWT выпущен раньше, чем создан пользователь: это cookie из прошлой
    // базы, где тот же id был у другого человека. iat в секундах, поэтому
    // createdAt округляется вниз до секунды.
    const createdAt = Math.floor(user.createdAt.getTime() / 1000);

    return claims.issuedAt >= createdAt ? user : null;
  }

  // Поля JWT или null, если cookie нет, подпись или срок неверны, либо sub
  // не целое положительное число. Алгоритм HS256 задан в JwtModule.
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
