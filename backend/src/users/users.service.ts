import { Injectable } from '@nestjs/common';
import type { AuthProvider } from '@vk-todo/shared';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

// Профиль от провайдера, уже переведённый в поля User (spec 5, 6).
export interface ProviderProfile {
  provider: AuthProvider;
  providerUserId: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
}

// Пользователи: создание и обновление при входе, поиск по id для guard'а.
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  // Пользователь определяется парой (provider, providerUserId): при первом
  // входе создаётся, при следующих — обновляется профиль (spec 6, пункт 3).
  upsertFromProvider(profile: ProviderProfile): Promise<User> {
    const { provider, providerUserId, ...details } = profile;

    return this.prisma.user.upsert({
      where: {
        provider_providerUserId: { provider, providerUserId },
      },
      create: profile,
      update: details,
    });
  }

  findById(id: number): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }
}
