// Конфиг Prisma CLI (migrate, generate). В Prisma 7.10 основное имя файла —
// prisma7.config.ts, а prisma.config.ts считается устаревшим.
// Prisma 7 сам .env не читает, поэтому подключаем dotenv явно.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  // В Prisma 7 адрес базы задаётся здесь, а не в schema.prisma.
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
