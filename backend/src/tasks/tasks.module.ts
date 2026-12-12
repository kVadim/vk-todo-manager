import { Module } from '@nestjs/common';
import { ListsModule } from '../lists/lists.module.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';

// Задачи (spec 7.3). ListsModule — ради findOwned: проверки, что список
// принадлежит пользователю. TasksService экспортируется для тестовых данных.
@Module({
  imports: [ListsModule],
  controllers: [TasksController],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}
