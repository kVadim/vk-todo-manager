import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import type { AuthProvider } from '@vk-todo/shared';
import type { CookieOptions, Request, Response } from 'express';
import type { StateStore } from 'passport-oauth2';
import {
  authCookieOptions,
  STATE_COOKIE_PATH,
  stateCookieName,
} from '../auth-cookies.js';

// Cookie состояния живёт 10 минут: этого хватает, чтобы войти у провайдера.
const STATE_TTL_SECONDS = 10 * 60;

// Содержимое cookie состояния. В нём нет sub, поэтому как cookie сессии
// оно не пройдёт, и наоборот: в JWT сессии нет state.
interface StatePayload {
  provider: AuthProvider;
  state: string;
  // PKCE code_verifier, только у Google.
  verifier?: string;
}

type StoreCallback = (err: Error | null, state?: string) => void;

// ok — PKCE verifier (Google), true (GitHub) или false, если state не прошёл
// проверку: тогда passport-oauth2 завершает вход неудачей, не обменивая код.
type VerifyCallback = (
  err: Error | null,
  ok: string | boolean,
  info?: { message: string },
) => void;

// Хранилище state и PKCE verifier в подписанной HttpOnly-cookie (spec 6,
// пункт 2). Passport по умолчанию держит их в req.session, а серверных
// сессий у нас нет. У каждого провайдера своя cookie todo_oauth_<provider>,
// поэтому вход в двух вкладках не мешает друг другу.
class CookieStateStore {
  private readonly cookieName: string;
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly provider: AuthProvider,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.cookieName = stateCookieName(provider);
    this.cookieOptions = authCookieOptions(config, STATE_COOKIE_PATH);
  }

  // Начало входа. passport-oauth2 выбирает вариант store() по числу
  // параметров: при пяти он передаёт PKCE verifier (у GitHub — undefined).
  // Число параметров менять нельзя.
  store(
    request: Request,
    verifier: string | undefined,
    _state: unknown,
    _meta: unknown,
    callback: StoreCallback,
  ): void {
    const state = randomBytes(32).toString('base64url');
    const payload: StatePayload = verifier
      ? { provider: this.provider, state, verifier }
      : { provider: this.provider, state };
    const token = this.jwt.sign(payload, { expiresIn: STATE_TTL_SECONDS });

    responseOf(request).cookie(this.cookieName, token, {
      ...this.cookieOptions,
      maxAge: STATE_TTL_SECONDS * 1000,
    });
    callback(null, state);
  }

  // Callback: state из адреса должен совпасть с подписанной cookie.
  // Вариант с тремя параметрами — его passport-oauth2 и ждёт. Удаляет
  // cookie контроллер на каждом callback: при ?error=... библиотека сюда
  // не заходит.
  verify(
    request: Request,
    providedState: unknown,
    callback: VerifyCallback,
  ): void {
    const token: unknown = request.cookies?.[this.cookieName];
    const payload = this.decode(token);
    const isValid =
      payload !== null &&
      payload.provider === this.provider &&
      typeof providedState === 'string' &&
      payload.state === providedState;

    if (!isValid) {
      callback(null, false, { message: 'Invalid authorization request state' });
      return;
    }

    callback(null, payload.verifier ?? true);
  }

  // Подпись и срок проверяет JwtService (HS256, JWT_SECRET).
  private decode(token: unknown): StatePayload | null {
    if (typeof token !== 'string' || token === '') {
      return null;
    }

    try {
      return this.jwt.verify<StatePayload>(token);
    } catch {
      return null;
    }
  }
}

// Express кладёт ответ в request.res — через него хранилище ставит cookie.
function responseOf(request: Request): Response {
  if (!request.res) {
    throw new Error('The response is not available on the request');
  }

  return request.res;
}

// В @types/passport-oauth2 нет вариантов store() с пятью параметрами,
// которыми библиотека пользуется для PKCE, отсюда приведение типа.
export function createStateStore(
  provider: AuthProvider,
  jwt: JwtService,
  config: ConfigService,
): StateStore {
  return new CookieStateStore(provider, jwt, config) as unknown as StateStore;
}
