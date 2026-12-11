import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type Profile } from 'passport-google-oauth20';
import type { User } from '../../generated/prisma/client.js';
import { UsersService } from '../../users/users.service.js';
import { createStateStore } from './cookie-state-store.js';
import { fromGoogleProfile } from './oauth-profile.js';

// Вход через Google: OAuth 2.0 со scopes OpenID Connect и PKCE (spec 6).
// Профиль берётся из userinfo, идентификатор — sub.
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    config: ConfigService,
    jwt: JwtService,
    private readonly users: UsersService,
  ) {
    super({
      clientID: config.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
      callbackURL: config.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
      scope: ['openid', 'email', 'profile'],
      pkce: true,
      store: createStateStore('google', jwt, config),
    });
  }

  // Вызывается после обмена кода и получения профиля. Токены Google нам
  // не нужны и нигде не сохраняются.
  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): Promise<User> {
    return this.users.upsertFromProvider(fromGoogleProfile(profile));
  }
}
