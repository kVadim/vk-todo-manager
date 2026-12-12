import {
  createParamDecorator,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../generated/prisma/client.js';

// Текущий пользователь, которого JwtAuthGuard положил в request.user.
// Только для закрытых маршрутов: на @Public() пользователя нет. Если его
// нет, 401, а не undefined: Prisma молча отбрасывает условие
// where: { userId: undefined }, и запрос ушёл бы по всем пользователям.
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User => {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.user) {
      throw new UnauthorizedException('Authentication required');
    }

    return request.user as User;
  },
);
