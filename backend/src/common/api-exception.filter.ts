import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { ApiError } from '@vk-todo/shared';
import type { Response } from 'express';
import { ValidationException } from './validation.js';

// Коды ошибок по HTTP-статусу (spec 7.2).
const ERROR_CODES: Partial<Record<number, string>> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
};

// Приводит любую ошибку HTTP-запроса к формату spec 7.2. Ошибки WebSocket
// сюда не попадают: gateway отвечает событием error сам (spec 8.4, F5).
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(exception);

    response.status(body.statusCode).json(body);
  }

  // Выбирает статус, код и текст ответа по типу ошибки.
  private toApiError(exception: unknown): ApiError {
    if (exception instanceof ValidationException) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: exception.details,
      };
    }

    // Ошибки middleware (например, битый JSON в body-parser) приходят не
    // как HttpException, но со статусом 4xx — отдаём его, а не 500.
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : clientErrorStatus(exception);

    if (status !== undefined && status < 500) {
      return {
        statusCode: status,
        error: ERROR_CODES[status] ?? HttpStatus[status] ?? 'HTTP_ERROR',
        message: messageOf(exception),
      };
    }

    // Всё остальное — 500 без стека и внутренних деталей (spec 7.2);
    // подробности остаются только в логе сервера.
    this.logger.error(
      exception instanceof Error ? exception.stack : String(exception),
    );

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'INTERNAL_ERROR',
      message: 'Internal server error',
    };
  }
}

// Статус 4xx у ошибки, которая не HttpException (поле status или
// statusCode, как у ошибок body-parser).
function clientErrorStatus(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null) {
    return undefined;
  }

  const { status, statusCode } = exception as {
    status?: unknown;
    statusCode?: unknown;
  };
  const value = typeof status === 'number' ? status : statusCode;

  return typeof value === 'number' && value >= 400 && value < 500
    ? value
    : undefined;
}

// Текст ошибки. У HttpException ответ бывает строкой или объектом
// { message }, где message — строка или массив строк.
function messageOf(exception: unknown): string {
  if (!(exception instanceof HttpException)) {
    return exception instanceof Error ? exception.message : 'Bad request';
  }

  const response = exception.getResponse();
  if (typeof response === 'string') {
    return response;
  }

  const { message } = response as { message?: unknown };
  if (Array.isArray(message)) {
    return message.join('; ');
  }

  return typeof message === 'string' ? message : exception.message;
}
