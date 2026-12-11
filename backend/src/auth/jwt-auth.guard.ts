import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { SESSION_COOKIE } from './auth-cookies.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';
import { SessionService } from './session.service.js';

// Глобальный guard (APP_GUARD в AuthModule): закрывает все маршруты, кроме
// помеченных @Public() (spec 7.1).
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly session: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }

    // Проверки JWT, наличия пользователя в базе и времени выпуска — в
    // SessionService.authenticate().
    const request = context.switchToHttp().getRequest<Request>();
    const user = await this.session.authenticate(
      request.cookies?.[SESSION_COOKIE],
    );
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    request.user = user;

    return true;
  }
}
