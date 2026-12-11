import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, type JwtModuleOptions } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { GithubStrategy } from './oauth/github.strategy.js';
import { GoogleStrategy } from './oauth/google.strategy.js';
import { SessionService } from './session.service.js';

// Вход через Google и GitHub, сессия и глобальный guard (spec 6, 7.1).
// SessionService экспортируется: он нужен тестовому входу и в F5 gateway.
@Module({
  imports: [
    UsersModule,
    // Один секрет подписывает cookie сессии и cookie состояния входа.
    // Алгоритм зафиксирован и при подписи, и при проверке.
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    SessionService,
    GoogleStrategy,
    GithubStrategy,
    // Здесь, а не в AppModule: зависимости guard'а живут в этом модуле.
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
  exports: [SessionService],
})
export class AuthModule {}
