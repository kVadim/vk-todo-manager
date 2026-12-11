import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type Profile } from 'passport-github2';
import type { User } from '../../generated/prisma/client.js';
import { UsersService } from '../../users/users.service.js';
import { createStateStore } from './cookie-state-store.js';
import { fromGithubProfile } from './oauth-profile.js';

// Вход через GitHub: OAuth 2.0, scopes read:user и user:email (spec 6).
// PKCE не используется, state проверяется так же, как у Google.
@Injectable()
export class GithubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(
    config: ConfigService,
    jwt: JwtService,
    private readonly users: UsersService,
  ) {
    super({
      clientID: config.getOrThrow<string>('GITHUB_CLIENT_ID'),
      clientSecret: config.getOrThrow<string>('GITHUB_CLIENT_SECRET'),
      callbackURL: config.getOrThrow<string>('GITHUB_CALLBACK_URL'),
      scope: ['read:user', 'user:email'],
      // Весь список из GET /user/emails с флагами verified: без этой опции
      // библиотека берёт основной адрес, даже неподтверждённый.
      allRawEmails: true,
      store: createStateStore('github', jwt, config),
    });
  }

  // Токен GitHub нам не нужен и нигде не сохраняется.
  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): Promise<User> {
    return this.users.upsertFromProvider(fromGithubProfile(profile));
  }
}
