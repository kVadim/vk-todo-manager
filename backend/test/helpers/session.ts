import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthProvider } from '@vk-todo/shared';
import type { User } from '../../src/generated/prisma/client.js';
import { UsersService } from '../../src/users/users.service.js';

export interface TestSession {
  user: User;
  // Значение для заголовка Cookie: "todo_session=<jwt>".
  cookie: string;
}

// Создаёт пользователя через UsersService и подписывает cookie сессии
// JwtService приложения. Не зависит от AUTH_TEST_LOGIN. Значения по
// умолчанию уникальны, поэтому каждый вызов даёт нового пользователя.
export async function createSession(
  app: INestApplication,
  overrides: {
    provider?: AuthProvider;
    providerUserId?: string;
    email?: string | null;
    displayName?: string;
  } = {},
): Promise<TestSession> {
  const users = app.get(UsersService, { strict: false });
  const jwt = app.get(JwtService, { strict: false });

  const user = await users.upsertFromProvider({
    provider: overrides.provider ?? 'github',
    providerUserId: overrides.providerUserId ?? randomUUID(),
    email: overrides.email === undefined ? null : overrides.email,
    displayName: overrides.displayName ?? 'Test User',
    avatarUrl: null,
  });
  const token = await jwt.signAsync({ sub: user.id }, { expiresIn: 3600 });

  return { user, cookie: `todo_session=${token}` };
}
