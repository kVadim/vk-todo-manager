import { ForbiddenException } from '@nestjs/common';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

// Методы, которые меняют данные.
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Защита от CSRF вдобавок к SameSite=Lax (spec 7.1). Браузер присылает
// Origin в каждом изменяющем запросе; если он не совпадает с адресом
// фронтенда (сторонний сайт, другой порт localhost), ответ 403. Без Origin
// приходят только не-браузерные клиенты (curl, тесты): cookie сессии сами
// они не получают. Ошибка уходит в глобальный exception filter (spec 7.2).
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
