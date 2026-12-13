import { Injectable } from '@nestjs/common';
import type { NotificationItem, NotificationType } from '@vk-todo/shared';
import { Clock } from '../clock/clock.js';
import { addDays } from '../clock/dates.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DUE_SOON_DAYS,
  notificationId,
  toNotifications,
} from './notification-rules.js';

const SKIPPED_ACK_ERRORS = new Set(['P2002', 'P2003']);

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  async findForUser(
    userId: number,
    types: readonly NotificationType[],
  ): Promise<NotificationItem[]> {
    if (types.length === 0) {
      return [];
    }

    const today = this.clock.today();
    const [tasks, acks] = await Promise.all([
      this.prisma.task.findMany({
        where: {
          userId,
          status: { not: 'DONE' },
          dueDate: { not: null, lte: addDays(today, DUE_SOON_DAYS) },
        },
        select: {
          id: true,
          title: true,
          status: true,
          dueDate: true,
          listId: true,
          list: { select: { name: true } },
        },
      }),
      this.prisma.notificationAck.findMany({
        where: { userId },
        select: { taskId: true, type: true, dueDate: true },
      }),
    ]);

    const acked = new Set(
      acks.map((ack) =>
        notificationId(ack.type as NotificationType, ack.taskId, ack.dueDate),
      ),
    );

    return toNotifications(
      tasks.map((task) => ({ ...task, listName: task.list.name })),
      today,
      types,
      acked,
    );
  }

  async ack(
    userId: number,
    types: readonly NotificationType[],
    ids: readonly string[],
  ): Promise<void> {
    const wanted = new Set(ids);
    const items = (await this.findForUser(userId, types)).filter((item) =>
      wanted.has(item.id),
    );

    for (const item of items) {
      try {
        await this.prisma.notificationAck.create({
          data: {
            userId,
            taskId: item.taskId,
            type: item.type,
            dueDate: item.dueDate,
          },
        });
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          !SKIPPED_ACK_ERRORS.has(error.code)
        ) {
          throw error;
        }
      }
    }
  }
}
