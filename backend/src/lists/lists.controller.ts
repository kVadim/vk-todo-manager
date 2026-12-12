import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { TaskList } from '@vk-todo/shared';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ParseIdPipe } from '../common/parse-id.pipe.js';
import type { User } from '../generated/prisma/client.js';
import { ListNameDto } from './dto/list-name.dto.js';
import { ListDto, toTaskList } from './dto/list.dto.js';
import { ListsService } from './lists.service.js';

// Списки текущего пользователя (spec 7.3). Маршруты закрыты глобальным
// JwtAuthGuard; владелец берётся только из сессии (@CurrentUser), никогда
// из тела или пути.
@ApiTags('lists')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'No valid session' })
@Controller('lists')
export class ListsController {
  constructor(private readonly lists: ListsService) {}

  @Get()
  @ApiOperation({ summary: 'Lists of the current user, in creation order' })
  @ApiOkResponse({ type: ListDto, isArray: true })
  async findAll(@CurrentUser() user: User): Promise<TaskList[]> {
    const lists = await this.lists.findAll(user.id);

    return lists.map(toTaskList);
  }

  @Post()
  @ApiOperation({ summary: 'Create a list' })
  @ApiCreatedResponse({ type: ListDto })
  @ApiBadRequestResponse({ description: 'Invalid name' })
  async create(
    @CurrentUser() user: User,
    @Body() body: ListNameDto,
  ): Promise<TaskList> {
    const list = await this.lists.create(user.id, body.name);

    return toTaskList(list);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename a list' })
  @ApiOkResponse({ type: ListDto })
  @ApiBadRequestResponse({ description: 'Invalid id or name' })
  @ApiNotFoundResponse({ description: 'No such list for this user' })
  async rename(
    @CurrentUser() user: User,
    @Param('id', ParseIdPipe) id: number,
    @Body() body: ListNameDto,
  ): Promise<TaskList> {
    const list = await this.lists.rename(user.id, id, body.name);

    return toTaskList(list);
  }

  // С F3 вместе со списком удаляются его задачи (spec 4, решение 4).
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a list' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No such list for this user' })
  async remove(
    @CurrentUser() user: User,
    @Param('id', ParseIdPipe) id: number,
  ): Promise<void> {
    await this.lists.remove(user.id, id);
  }
}
