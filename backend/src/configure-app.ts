import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WsAdapter } from '@nestjs/platform-ws';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { originCheck } from './common/origin-check.js';

// Общая настройка приложения. Её вызывают и main.ts, и e2e-тесты, чтобы
// тесты проверяли приложение ровно в той конфигурации, в какой оно работает.
// Глобальные pipe и filter подключены в AppModule (APP_PIPE, APP_FILTER).
export function configureApp(app: INestApplication): void {
  // Все HTTP-маршруты под /api: прокси фронтенда отправляет на бэкенд
  // только этот путь (spec 3, 7.1).
  app.setGlobalPrefix('api');

  // Разбор cookie: сессия todo_session и state входа (spec 6, F1).
  app.use(cookieParser());

  // Изменяющие запросы с чужим Origin получают 403 (spec 7.1). Origin —
  // схема, хост и порт FRONTEND_URL, без пути и слеша на конце.
  const frontendUrl = app.get(ConfigService).getOrThrow<string>('FRONTEND_URL');
  app.use(originCheck(new URL(frontendUrl).origin));

  // Обычный WebSocket (пакет ws) вместо Socket.IO по умолчанию — spec 2 и 8.
  // Формат сообщений у WsAdapter — { event, data }, как в spec 8.1.
  app.useWebSocketAdapter(new WsAdapter(app));

  setupSwagger(app);
}

// Swagger UI на /api/docs, JSON-описание на /api/docs-json (spec 2, 12).
function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('To-Do Manager API')
    .setDescription('REST API of the Personal To-Do Manager')
    .setVersion('0.1.0')
    .addCookieAuth('todo_session')
    .build();
  const document = SwaggerModule.createDocument(app, config);

  // useGlobalPrefix: путь docs получает префикс /api, как и остальные.
  SwaggerModule.setup('docs', app, document, { useGlobalPrefix: true });
}
