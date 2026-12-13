import { Module } from '@nestjs/common';
import { ConditionalModule, ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AuthModule } from './auth/auth.module.js';
import { isTestLoginEnabled } from './auth/test-login/test-login.condition.js';
import { TestLoginModule } from './auth/test-login/test-login.module.js';
import { ClockModule } from './clock/clock.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { createValidationPipe } from './common/validation.js';
import { validateEnv } from './config/env.js';
import { ListsModule } from './lists/lists.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SampleDataModule } from './sample-data/sample-data.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { UsersModule } from './users/users.module.js';

// Корневой модуль приложения. Модуль уведомлений подключится сюда в F5.
@Module({
  imports: [
    // Читает backend/.env и проверяет переменные при старте (spec 11).
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    ClockModule,
    UsersModule,
    AuthModule,
    ListsModule,
    TasksModule,
    SampleDataModule,
    NotificationsModule,
    // Тестовый вход: если флаг выключен, модуль не подключается вовсе и
    // маршрута нет (spec 6). Условие проверяется один раз при старте,
    // после загрузки .env.
    ConditionalModule.registerWhen(TestLoginModule, isTestLoginEnabled, {
      debug: false,
    }),
  ],
  providers: [
    // Глобальные pipe и filter заданы провайдерами, а не через
    // app.useGlobal*(): так они действуют и в тестах, собранных из AppModule.
    {
      provide: APP_PIPE,
      useFactory: createValidationPipe,
    },
    {
      provide: APP_FILTER,
      useClass: ApiExceptionFilter,
    },
  ],
})
export class AppModule {}
