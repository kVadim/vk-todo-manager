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

const ERROR_CODES: Partial<Record<number, string>> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(exception);

    response.status(body.statusCode).json(body);
  }

  private toApiError(exception: unknown): ApiError {
    if (exception instanceof ValidationException) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: exception.details,
      };
    }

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
