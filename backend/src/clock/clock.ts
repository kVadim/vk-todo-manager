import { Injectable } from '@nestjs/common';
import { toIsoDate } from './dates.js';

// Источник «сегодня» (spec 7.1). Сервисы берут дату только отсюда, а не
// через new Date(). Абстрактный класс одновременно служит токеном DI:
// тесты подменяют его через overrideProvider(Clock).
export abstract class Clock {
  // Сегодняшняя дата в формате YYYY-MM-DD.
  abstract today(): string;
}

// Настоящие часы: локальная дата сервера. Часовой пояс — системный или из
// переменной TZ (spec 4, решение 7).
@Injectable()
export class SystemClock extends Clock {
  today(): string {
    // Единственное место, где new Date() используется для «сегодня».
    return toIsoDate(new Date());
  }
}
