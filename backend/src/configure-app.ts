import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { WsAdapter } from '@nestjs/platform-ws';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { originCheck } from './common/origin-check.js';

export function configureApp(app: NestExpressApplication): void {
  app.disable('x-powered-by');
  app.setGlobalPrefix('api');

  app.use(cookieParser());

  const frontendUrl = app.get(ConfigService).getOrThrow<string>('FRONTEND_URL');
  app.use(originCheck(new URL(frontendUrl).origin));

  app.useWebSocketAdapter(new WsAdapter(app));

  setupSwagger(app);
}

function setupSwagger(app: NestExpressApplication): void {
  const config = new DocumentBuilder()
    .setTitle('To-Do Manager API')
    .setDescription('REST API of the Personal To-Do Manager')
    .setVersion('0.1.0')
    .addCookieAuth('todo_session')
    .build();
  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('docs', app, document, { useGlobalPrefix: true });
}
