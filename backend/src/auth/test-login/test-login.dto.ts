import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { AuthProvider } from '@vk-todo/shared';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { AUTH_PROVIDERS } from '../auth-user.dto.js';

// Тело POST /api/auth/test-login (spec 6): данные, которые иначе пришли бы
// от провайдера.
export class TestLoginDto {
  @ApiProperty({ enum: AUTH_PROVIDERS, example: 'github' })
  @IsIn(AUTH_PROVIDERS)
  provider: AuthProvider;

  // Только id вида test-…: у настоящих пользователей Google и GitHub id
  // числовые, поэтому тестовый вход не откроет чужой аккаунт.
  @ApiProperty({ example: 'test-user-1', pattern: '^test-' })
  @IsString()
  @Matches(/^test-/, { message: 'providerUserId must start with "test-"' })
  @MaxLength(255)
  providerUserId: string;

  @ApiProperty({ example: 'Test User' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  displayName: string;

  @ApiPropertyOptional({ example: 'test@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;
}
