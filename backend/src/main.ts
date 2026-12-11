import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

// Точка входа: создаёт приложение, применяет общую настройку и слушает
// порт из проверенного конфига (PORT, по умолчанию 3000).
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  // Только loopback: приложение запускается локально, браузер ходит через
  // прокси :4200, и из локальной сети бэкенд не виден (spec 3).
  const port = app.get(ConfigService).getOrThrow<number>('PORT');
  await app.listen(port, '127.0.0.1');
}
await bootstrap();
