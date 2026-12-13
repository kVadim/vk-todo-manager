import type { IncomingMessage } from 'node:http';
import { SESSION_COOKIE } from '../auth/auth-cookies.js';

// Значение cookie сессии из заголовка Cookie запроса на подключение
// (spec 8.1). cookie-parser подключён к HTTP-маршрутам и на запрос
// подключения WebSocket не действует. Нет cookie или она битая — undefined:
// SessionService.authenticate() вернёт null.
export function sessionCookieOf(request: IncomingMessage): string | undefined {
  const header = request.headers.cookie;
  if (!header) {
    return undefined;
  }

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== SESSION_COOKIE) {
      continue;
    }

    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }

  return undefined;
}
