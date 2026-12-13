import { Injectable } from '@nestjs/common';
import type { AuthProvider, NotificationSettings } from '@vk-todo/shared';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface ProviderProfile {
  provider: AuthProvider;
  providerUserId: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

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

  updateNotificationSettings(
    userId: number,
    settings: NotificationSettings,
  ): Promise<User> {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        notifyOverdue: settings.types.includes('overdue'),
        notifyDueSoon: settings.types.includes('due_soon'),
        notifyIntervalSec: settings.intervalSec,
      },
    });
  }
}
