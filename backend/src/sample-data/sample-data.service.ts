import { ConflictException, Injectable } from '@nestjs/common';
import type { TaskPriority, TaskStatus } from '@vk-todo/shared';
import { Clock } from '../clock/clock.js';
import { addDays } from '../clock/dates.js';
import type { ListWithCounts } from '../lists/dto/list.dto.js';
import { ListsService } from '../lists/lists.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TasksService } from '../tasks/tasks.service.js';

interface SampleTask {
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  // Срок — через столько дней от сегодня; нет — задача без срока.
  dueInDays?: number;
}

interface SampleList {
  name: string;
  tasks: SampleTask[];
}

// Тестовые данные (spec 7.3): сроки от сегодняшнего дня, чтобы сразу
// работали фильтры и уведомления. 2 просроченные (не DONE), 1 на сегодня,
// 2 в ближайшие три дня, 2 на неделе, остальные позже или без срока.
const SAMPLE_LISTS: SampleList[] = [
  {
    name: 'Work',
    tasks: [
      {
        title: 'Prepare quarterly report',
        description: 'Revenue, costs and the plan for the next quarter.',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueInDays: -3,
      },
      {
        title: 'Reply to client feedback',
        status: 'TODO',
        priority: 'MEDIUM',
        dueInDays: -1,
      },
      {
        title: 'Write stand-up notes',
        status: 'TODO',
        priority: 'LOW',
        dueInDays: 0,
      },
      {
        title: 'Review pull requests',
        description: 'Two open requests in the backend repository.',
        status: 'TODO',
        priority: 'HIGH',
        dueInDays: 1,
      },
      {
        title: 'Plan the next sprint',
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        dueInDays: 5,
      },
      {
        title: 'Update project documentation',
        status: 'DONE',
        priority: 'LOW',
        dueInDays: 14,
      },
    ],
  },
  {
    name: 'Personal',
    tasks: [
      {
        title: 'Pay the electricity bill',
        status: 'TODO',
        priority: 'HIGH',
        dueInDays: 3,
      },
      {
        title: 'Book a dentist appointment',
        status: 'TODO',
        priority: 'MEDIUM',
        dueInDays: 6,
      },
      {
        title: 'Buy a birthday gift',
        description: 'Something for the garden.',
        status: 'TODO',
        priority: 'MEDIUM',
        dueInDays: 14,
      },
      {
        title: 'Read a book about habits',
        status: 'TODO',
        priority: 'LOW',
      },
    ],
  },
];

const CONFLICT_MESSAGE = 'Sample data can only be added when you have no lists';

// POST /api/sample-data. Данные создаются через ListsService и
// TasksService, чтобы не обходить проверки и заполнение searchText
// (архитектура 2.1). Только если у пользователя ещё нет списков.
@Injectable()
export class SampleDataService {
  // Пользователи, для которых данные сейчас создаются. Без этого два
  // одновременных запроса оба видели бы «списков нет» и создавали данные
  // дважды. Сервер — один процесс, поэтому хватает памяти.
  private readonly inProgress = new Set<number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly lists: ListsService,
    private readonly tasks: TasksService,
    private readonly clock: Clock,
  ) {}

  // Проверка и пометка идут до первого await, поэтому второй запрос
  // увидит пометку первого.
  async create(userId: number): Promise<ListWithCounts[]> {
    if (this.inProgress.has(userId)) {
      throw new ConflictException(CONFLICT_MESSAGE);
    }

    this.inProgress.add(userId);
    try {
      return await this.createLists(userId);
    } finally {
      this.inProgress.delete(userId);
    }
  }

  private async createLists(userId: number): Promise<ListWithCounts[]> {
    const existing = await this.prisma.list.count({ where: { userId } });
    if (existing > 0) {
      throw new ConflictException(CONFLICT_MESSAGE);
    }

    const today = this.clock.today();
    for (const sample of SAMPLE_LISTS) {
      const list = await this.lists.create(userId, sample.name);
      for (const task of sample.tasks) {
        await this.tasks.create(userId, list.id, {
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          dueDate:
            task.dueInDays === undefined
              ? null
              : addDays(today, task.dueInDays),
        });
      }
    }

    return this.lists.findAll(userId);
  }
}
