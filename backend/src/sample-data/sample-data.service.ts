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
  dueInDays?: number;
}

interface SampleList {
  name: string;
  tasks: SampleTask[];
}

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

@Injectable()
export class SampleDataService {
  private readonly inProgress = new Set<number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly lists: ListsService,
    private readonly tasks: TasksService,
    private readonly clock: Clock,
  ) {}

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
