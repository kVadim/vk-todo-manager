import { Controller, Post } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { TaskList } from '@vk-todo/shared';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { User } from '../generated/prisma/client.js';
import { ListDto, toTaskList } from '../lists/dto/list.dto.js';
import { SampleDataService } from './sample-data.service.js';

// Тестовые данные по кнопке (spec 4, решение 10; 7.3).
@ApiTags('sample-data')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'No valid session' })
@Controller('sample-data')
export class SampleDataController {
  constructor(private readonly sampleData: SampleDataService) {}

  @Post()
  @ApiOperation({
    summary: 'Create two sample lists with tasks due around today',
  })
  @ApiCreatedResponse({ type: ListDto, isArray: true })
  @ApiConflictResponse({ description: 'The user already has lists' })
  async create(@CurrentUser() user: User): Promise<TaskList[]> {
    const lists = await this.sampleData.create(user.id);

    return lists.map(toTaskList);
  }
}
