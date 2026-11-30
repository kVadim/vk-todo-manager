import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ClockModule } from './clock/clock.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { createValidationPipe } from './common/validation.js';
import { validateEnv } from './config/env.js';
import { PrismaModule } from './prisma/prisma.module.js';

// Корневой модуль приложения. Модули фич (Auth, списки, задачи…)
// подключаются сюда в F1–F5.
@Module({
  imports: [
    // Читает backend/.env и проверяет переменные при старте (spec 11).
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    ClockModule,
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
