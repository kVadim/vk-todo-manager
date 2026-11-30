import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../generated/prisma/client.js';

// Клиент Prisma как сервис Nest: один экземпляр на всё приложение.
// Prisma 7 работает с SQLite только через адаптер (spec 2).
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  // DATABASE_URL уже проверен ConfigModule при старте. Относительный путь
  // (file:./dev.db) считается от рабочей папки процесса — это backend/,
  // там же базу создаёт Prisma CLI.
  constructor(config: ConfigService) {
    const url = config.getOrThrow<string>('DATABASE_URL');
    super({ adapter: new PrismaBetterSqlite3({ url }) });
  }

  // Подключаемся при старте, чтобы ошибка пути к базе была видна сразу,
  // а не на первом запросе.
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
