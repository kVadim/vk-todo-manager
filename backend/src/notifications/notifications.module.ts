import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsGateway } from './notifications.gateway.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [AuthModule, UsersModule],
  providers: [NotificationsGateway, NotificationsService],
})
export class NotificationsModule {}
