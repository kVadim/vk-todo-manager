import { Module } from '@nestjs/common';
import { ListsModule } from '../lists/lists.module.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { SampleDataController } from './sample-data.controller.js';
import { SampleDataService } from './sample-data.service.js';

// Тестовые данные (spec 7.3): списки и задачи создаются через их сервисы.
@Module({
  imports: [ListsModule, TasksModule],
  controllers: [SampleDataController],
  providers: [SampleDataService],
})
export class SampleDataModule {}
