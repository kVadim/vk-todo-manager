import { Module } from '@nestjs/common';
import { ListsController } from './lists.controller.js';
import { ListsService } from './lists.service.js';

// Списки (spec 7.3). ListsService экспортируется: findOwned нужен задачам
// и тестовым данным в F3.
@Module({
  controllers: [ListsController],
  providers: [ListsService],
  exports: [ListsService],
})
export class ListsModule {}
