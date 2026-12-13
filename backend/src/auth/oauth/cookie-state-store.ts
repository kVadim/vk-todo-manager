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

const STATE_TTL_SECONDS = 10 * 60;

interface StatePayload {
  provider: AuthProvider;
  state: string;
  verifier?: string;
}

type StoreCallback = (err: Error | null, state?: string) => void;

type VerifyCallback = (
  err: Error | null,
  ok: string | boolean,
  info?: { message: string },
) => void;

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

function responseOf(request: Request): Response {
  if (!request.res) {
    throw new Error('The response is not available on the request');
  }

  return request.res;
}

export function createStateStore(
  provider: AuthProvider,
  jwt: JwtService,
  config: ConfigService,
): StateStore {
  return new CookieStateStore(provider, jwt, config) as unknown as StateStore;
}
