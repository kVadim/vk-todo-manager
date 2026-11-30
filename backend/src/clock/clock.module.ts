import { Global, Module } from '@nestjs/common';
import { Clock, SystemClock } from './clock.js';

// Глобальный модуль: Clock доступен во всех модулях без импорта.
// В приложении это SystemClock, в тестах — подменённые часы.
@Global()
@Module({
  providers: [{ provide: Clock, useClass: SystemClock }],
  exports: [Clock],
})
export class ClockModule {}
