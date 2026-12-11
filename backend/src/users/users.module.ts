import { Module } from '@nestjs/common';
import { UsersService } from './users.service.js';

// UsersService нужен входу (AuthModule), а в F5 — и WebSocket-уведомлениям.
@Module({
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
