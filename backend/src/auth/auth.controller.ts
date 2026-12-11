import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiCookieAuth,
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthProvider, AuthUser } from '@vk-todo/shared';
import type { CookieOptions, Request, Response } from 'express';
import type { User } from '../generated/prisma/client.js';
import {
  authCookieOptions,
  STATE_COOKIE_PATH,
  stateCookieName,
} from './auth-cookies.js';
import { AuthUserDto, toAuthUser } from './auth-user.dto.js';
import { CurrentUser } from './current-user.decorator.js';
import { GithubAuthGuard, GoogleAuthGuard } from './oauth/oauth.guards.js';
import { Public } from './public.decorator.js';
import { SessionService } from './session.service.js';

// Вход, текущий пользователь и выход (spec 6).
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  // Куда вернуть пользователя после успешного входа и после ошибки.
  private readonly homeUrl: string;
  private readonly loginErrorUrl: string;
  private readonly stateCookieOptions: CookieOptions;

  constructor(
    private readonly session: SessionService,
    config: ConfigService,
  ) {
    const frontendUrl = config.getOrThrow<string>('FRONTEND_URL');
    this.homeUrl = new URL('/', frontendUrl).toString();
    this.loginErrorUrl = new URL(
      '/login?error=oauth_failed',
      frontendUrl,
    ).toString();
    this.stateCookieOptions = authCookieOptions(config, STATE_COOKIE_PATH);
  }

  // Начало входа: guard (стратегия) сам перенаправляет к провайдеру.
  // Тело метода выполняется, только если стратегия не смогла этого сделать.
  @Public()
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  @ApiOperation({ summary: 'Start sign-in with Google' })
  @ApiFoundResponse({ description: 'Redirect to Google' })
  startGoogle(@Res() response: Response): void {
    response.redirect(this.loginErrorUrl);
  }

  @Public()
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  @ApiOperation({ summary: 'Finish sign-in with Google' })
  @ApiFoundResponse({
    description: 'Redirect to the app, or to /login?error=oauth_failed',
  })
  googleCallback(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    return this.finishSignIn('google', request, response);
  }

  @Public()
  @Get('github')
  @UseGuards(GithubAuthGuard)
  @ApiOperation({ summary: 'Start sign-in with GitHub' })
  @ApiFoundResponse({ description: 'Redirect to GitHub' })
  startGithub(@Res() response: Response): void {
    response.redirect(this.loginErrorUrl);
  }

  @Public()
  @Get('github/callback')
  @UseGuards(GithubAuthGuard)
  @ApiOperation({ summary: 'Finish sign-in with GitHub' })
  @ApiFoundResponse({
    description: 'Redirect to the app, or to /login?error=oauth_failed',
  })
  githubCallback(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    return this.finishSignIn('github', request, response);
  }

  // Текущий пользователь. Без сессии ответ 401 даёт глобальный guard —
  // так фронтенд при старте узнаёт, вошёл ли пользователь (spec 6).
  @Get('me')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Current user' })
  @ApiOkResponse({ type: AuthUserDto })
  @ApiUnauthorizedResponse({ description: 'No valid session' })
  me(@CurrentUser() user: User): AuthUser {
    return toAuthUser(user);
  }

  // Выход требует сессии, как и все эндпоинты, кроме входа (spec 7.1).
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Sign out: delete the session cookie' })
  @ApiNoContentResponse({ description: 'Signed out' })
  @ApiUnauthorizedResponse({ description: 'No valid session' })
  logout(@Res({ passthrough: true }) response: Response): void {
    this.session.clear(response);
  }

  // Завершение входа: guard положил в request.user пользователя или null
  // при любой ошибке (oauth.guards.ts).
  private async finishSignIn(
    provider: AuthProvider,
    request: Request,
    response: Response,
  ): Promise<void> {
    // Cookie состояния одноразовая: удаляем на каждом callback, в том числе
    // когда провайдер вернул ?error=... и хранилище state не вызывалось
    // (spec 6, пункт 2).
    response.clearCookie(stateCookieName(provider), this.stateCookieOptions);

    const user = request.user as User | null | undefined;
    if (!user) {
      response.redirect(this.loginErrorUrl);
      return;
    }

    await this.session.issue(response, user.id);
    response.redirect(this.homeUrl);
  }
}
