import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Res,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '@vk-todo/shared';
import type { Response } from 'express';
import { UsersService } from '../../users/users.service.js';
import { AuthUserDto, toAuthUser } from '../auth-user.dto.js';
import { Public } from '../public.decorator.js';
import { SessionService } from '../session.service.js';
import { TestLoginDto } from './test-login.dto.js';

@ApiTags('auth')
@Controller('auth')
export class TestLoginController {
  constructor(
    private readonly users: UsersService,
    private readonly session: SessionService,
  ) {}

  @Public()
  @Post('test-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Development only: sign in without Google or GitHub',
  })
  @ApiOkResponse({ type: AuthUserDto })
  async testLogin(
    @Body() body: TestLoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthUser> {
    const user = await this.users.upsertFromProvider({
      provider: body.provider,
      providerUserId: body.providerUserId,
      displayName: body.displayName,
      email: body.email ?? null,
      avatarUrl: null,
    });
    await this.session.issue(response, user.id);

    return toAuthUser(user);
  }
}
