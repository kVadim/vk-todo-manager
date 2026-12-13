import type {
  ClientMessage,
  NotificationInterval,
  NotificationSettings,
  NotificationType,
} from '@vk-todo/shared';
import { plainToInstance } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  MaxLength,
  validate,
} from 'class-validator';
import type { RawData } from 'ws';
import { isDeeperThan, MAX_BODY_DEPTH } from '../common/validation.js';
import {
  NOTIFICATION_INTERVALS,
  NOTIFICATION_TYPES,
} from './notification-values.js';

export const MAX_ACK_IDS = 400;

class SubscribeData {
  @IsArray({ message: 'types must be an array' })
  @ArrayUnique({ message: 'types must not repeat' })
  @IsIn(NOTIFICATION_TYPES, {
    each: true,
    message: 'types must contain only overdue and due_soon',
  })
  types: NotificationType[];

  @IsIn(NOTIFICATION_INTERVALS, {
    message: 'intervalSec must be one of 30, 60, 300',
  })
  intervalSec: NotificationInterval;
}

class AckData {
  @IsArray({ message: 'ids must be an array' })
  @ArrayMaxSize(MAX_ACK_IDS)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  ids: string[];
}

export type ParseResult =
  { ok: true; message: ClientMessage } | { ok: false; error: string };

export async function parseClientMessage(
  raw: RawData,
  isBinary: boolean,
): Promise<ParseResult> {
  if (isBinary) {
    return { ok: false, error: 'Messages must be JSON text' };
  }

  let value: unknown;
  try {
    value = JSON.parse(rawText(raw));
  } catch {
    return { ok: false, error: 'Message is not valid JSON' };
  }

  if (isDeeperThan(value, MAX_BODY_DEPTH)) {
    return { ok: false, error: 'Message is nested too deeply' };
  }
  if (!isRecord(value) || typeof value.event !== 'string') {
    return { ok: false, error: 'Message must be { event, data }' };
  }

  const extra = Object.keys(value).find(
    (key) => key !== 'event' && key !== 'data',
  );
  if (extra !== undefined) {
    return { ok: false, error: 'Message must have only event and data' };
  }

  switch (value.event) {
    case 'subscribe': {
      const error = await dataError(SubscribeData, value.data);

      return error
        ? { ok: false, error }
        : {
            ok: true,
            message: { event: 'subscribe', data: toSubscribe(value.data) },
          };
    }
    case 'ack': {
      const error = await dataError(AckData, value.data);

      return error
        ? { ok: false, error }
        : {
            ok: true,
            message: { event: 'ack', data: { ids: toIds(value.data) } },
          };
    }
    default:
      return { ok: false, error: 'Unknown event' };
  }
}

async function dataError(
  type: new () => object,
  data: unknown,
): Promise<string | null> {
  if (!isRecord(data)) {
    return 'data must be an object';
  }

  const errors = await validate(plainToInstance(type, data), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.some((error) => error.constraints?.['whitelistValidation'])) {
    return 'data has unknown fields';
  }

  const constraints = errors[0]?.constraints;
  if (!constraints) {
    return errors.length > 0 ? 'Invalid data' : null;
  }

  return (
    constraints['isArray'] ?? Object.values(constraints)[0] ?? 'Invalid data'
  );
}

function toSubscribe(data: unknown): NotificationSettings {
  const { types, intervalSec } = data as SubscribeData;

  return {
    types: NOTIFICATION_TYPES.filter((type) => types.includes(type)),
    intervalSec,
  };
}

function toIds(data: unknown): string[] {
  return [...(data as AckData).ids];
}

function rawText(raw: RawData): string {
  if (Array.isArray(raw)) {
    return Buffer.concat(raw).toString('utf8');
  }

  return (raw instanceof ArrayBuffer ? Buffer.from(raw) : raw).toString('utf8');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
