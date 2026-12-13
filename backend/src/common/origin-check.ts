import { ForbiddenException } from '@nestjs/common';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function originCheck(allowedOrigin: string): RequestHandler {
  return (request: Request, _response: Response, next: NextFunction) => {
    const origin = request.headers.origin;
    const isForeign =
      UNSAFE_METHODS.has(request.method) &&
      origin !== undefined &&
      origin !== allowedOrigin;

    next(
      isForeign
        ? new ForbiddenException('Cross-origin request rejected')
        : undefined,
    );
  };
}
