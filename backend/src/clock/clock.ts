import { Injectable } from '@nestjs/common';
import { toIsoDate } from './dates.js';

export abstract class Clock {
  abstract today(): string;
}

@Injectable()
export class SystemClock extends Clock {
  today(): string {
    return toIsoDate(new Date());
  }
}
