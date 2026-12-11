import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../generated/prisma/client.js';

// Текущий пользователь, которого JwtAuthGuard положил в request.user.
// Только для закрытых маршрутов: на @Public() пользователя нет.
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User => {
    const request = context.switchToHttp().getRequest<Request>();

    return request.user as User;
  },
);
