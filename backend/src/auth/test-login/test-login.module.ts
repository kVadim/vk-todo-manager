import { Logger, Module, type OnModuleInit } from '@nestjs/common';
import { UsersModule } from '../../users/users.module.js';
import { AuthModule } from '../auth.module.js';
import { TestLoginController } from './test-login.controller.js';

// Подключается в AppModule через ConditionalModule, только если
// isTestLoginEnabled() (test-login.condition.ts).
@Module({
  imports: [AuthModule, UsersModule],
  controllers: [TestLoginController],
})
export class TestLoginModule implements OnModuleInit {
  private readonly logger = new Logger(TestLoginModule.name);

  // Включённый тестовый вход должен быть заметен в логе при старте.
  onModuleInit(): void {
    this.logger.warn(
      'POST /api/auth/test-login is enabled (AUTH_TEST_LOGIN=true): ' +
        'use it only for local development',
    );
  }
}
