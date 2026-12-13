import { ApiProperty } from '@nestjs/swagger';
import type { AuthProvider, AuthUser } from '@vk-todo/shared';
import type { User } from '../generated/prisma/client.js';

export const AUTH_PROVIDERS = [
  'google',
  'github',
] as const satisfies readonly AuthProvider[];

export class AuthUserDto implements AuthUser {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ enum: AUTH_PROVIDERS, example: 'github' })
  provider: AuthProvider;

  @ApiProperty({ type: String, nullable: true, example: null })
  email: string | null;

  @ApiProperty({ example: 'octocat' })
  displayName: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'https://avatars.githubusercontent.com/u/1',
  })
  avatarUrl: string | null;
}

export function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    provider: user.provider as AuthProvider,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  };
}
