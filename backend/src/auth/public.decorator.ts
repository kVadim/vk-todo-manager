import { SetMetadata, type CustomDecorator } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

// Маршрут без сессии. Только эндпоинты входа (spec 7.1): все остальные
// закрыты глобальным JwtAuthGuard.
export const Public = (): CustomDecorator => SetMetadata(IS_PUBLIC_KEY, true);
