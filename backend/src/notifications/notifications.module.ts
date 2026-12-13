import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsGateway } from './notifications.gateway.js';
import { NotificationsService } from './notifications.service.js';

// Уведомления по WebSocket (spec 8). SessionService из AuthModule проверяет
// cookie при подключении, UsersService сохраняет настройки. О задачах
// модуль узнаёт только запросом при пересчёте: TasksModule о WebSocket не
// знает (архитектура 2.2).
@Module({
  imports: [AuthModule, UsersModule],
  providers: [NotificationsGateway, NotificationsService],
})
export class NotificationsModule {}
