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
  Query,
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
import type { Task } from '@vk-todo/shared';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ParseIdPipe } from '../common/parse-id.pipe.js';
import type { User } from '../generated/prisma/client.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { TaskQueryDto } from './dto/task-query.dto.js';
import { TaskDto, toTask } from './dto/task.dto.js';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { TasksService } from './tasks.service.js';

// Задачи текущего пользователя (spec 7.3): по списку — /lists/:listId/tasks,
// всех списков — /tasks, по задаче — /tasks/:id. Маршруты закрыты
// глобальным JwtAuthGuard; владелец берётся только из сессии.
@ApiTags('tasks')
@ApiCookieAuth()
@ApiUnauthorizedResponse({ description: 'No valid session' })
@Controller()
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get('lists/:listId/tasks')
  @ApiOperation({
    summary: 'Tasks of a list, filtered and sorted as in spec 7.4',
  })
  @ApiOkResponse({ type: TaskDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Invalid list id or query' })
  @ApiNotFoundResponse({ description: 'No such list for this user' })
  async findInList(
    @CurrentUser() user: User,
    @Param('listId', ParseIdPipe) listId: number,
    @Query() query: TaskQueryDto,
  ): Promise<Task[]> {
    const tasks = await this.tasks.findInList(user.id, listId, query);

    return tasks.map(toTask);
  }

  // «All tasks» (spec 7.3): те же параметры и порядок, что у запроса по
  // списку.
  @Get('tasks')
  @ApiOperation({
    summary: 'Tasks of all lists of the user, filtered and sorted',
  })
  @ApiOkResponse({ type: TaskDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Invalid query' })
  async findAll(
    @CurrentUser() user: User,
    @Query() query: TaskQueryDto,
  ): Promise<Task[]> {
    const tasks = await this.tasks.findAll(user.id, query);

    return tasks.map(toTask);
  }

  @Post('lists/:listId/tasks')
  @ApiOperation({ summary: 'Create a task in a list' })
  @ApiCreatedResponse({ type: TaskDto })
  @ApiBadRequestResponse({ description: 'Invalid list id or task fields' })
  @ApiNotFoundResponse({ description: 'No such list for this user' })
  async create(
    @CurrentUser() user: User,
    @Param('listId', ParseIdPipe) listId: number,
    @Body() body: CreateTaskDto,
  ): Promise<Task> {
    const task = await this.tasks.create(user.id, listId, body);

    return toTask(task);
  }

  @Patch('tasks/:id')
  @ApiOperation({
    summary: 'Change task fields; dueDate: null clears the due date',
  })
  @ApiOkResponse({ type: TaskDto })
  @ApiBadRequestResponse({ description: 'Invalid id or task fields' })
  @ApiNotFoundResponse({ description: 'No such task for this user' })
  async update(
    @CurrentUser() user: User,
    @Param('id', ParseIdPipe) id: number,
    @Body() body: UpdateTaskDto,
  ): Promise<Task> {
    const task = await this.tasks.update(user.id, id, body);

    return toTask(task);
  }

  @Delete('tasks/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a task' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'No such task for this user' })
  async remove(
    @CurrentUser() user: User,
    @Param('id', ParseIdPipe) id: number,
  ): Promise<void> {
    await this.tasks.remove(user.id, id);
  }
}
