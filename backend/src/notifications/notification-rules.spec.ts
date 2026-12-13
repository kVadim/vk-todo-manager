import type { NotificationType } from '@vk-todo/shared';
import {
  notificationId,
  toNotifications,
  type NotificationTask,
} from './notification-rules.js';

const TODAY = '2026-06-15';
const BOTH: NotificationType[] = ['overdue', 'due_soon'];

function task(overrides: Partial<NotificationTask> = {}): NotificationTask {
  return {
    id: 1,
    title: 'Task',
    status: 'TODO',
    dueDate: TODAY,
    listId: 10,
    listName: 'List',
    ...overrides,
  };
}

describe('toNotifications', () => {
  it('treats a due date before today as overdue', () => {
    const [item] = toNotifications(
      [task({ dueDate: '2026-06-14' })],
      TODAY,
      BOTH,
      new Set(),
    );

    expect(item?.type).toBe('overdue');
  });

  it.each(['2026-06-15', '2026-06-18'])('treats %s as due_soon', (dueDate) => {
    const [item] = toNotifications([task({ dueDate })], TODAY, BOTH, new Set());

    expect(item?.type).toBe('due_soon');
  });

  it('ignores a task due four days from today', () => {
    expect(
      toNotifications(
        [task({ dueDate: '2026-06-19' })],
        TODAY,
        BOTH,
        new Set(),
      ),
    ).toEqual([]);
  });

  it('ignores DONE tasks', () => {
    expect(
      toNotifications(
        [task({ status: 'DONE', dueDate: '2026-06-10' })],
        TODAY,
        BOTH,
        new Set(),
      ),
    ).toEqual([]);
  });

  it('ignores tasks without a due date', () => {
    expect(
      toNotifications([task({ dueDate: null })], TODAY, BOTH, new Set()),
    ).toEqual([]);
  });

  it('returns only enabled types', () => {
    const tasks = [
      task({ id: 1, dueDate: '2026-06-14' }),
      task({ id: 2, dueDate: '2026-06-16' }),
    ];

    expect(
      toNotifications(tasks, TODAY, ['overdue'], new Set()).map((i) => i.type),
    ).toEqual(['overdue']);
    expect(
      toNotifications(tasks, TODAY, ['due_soon'], new Set()).map((i) => i.type),
    ).toEqual(['due_soon']);
    expect(toNotifications(tasks, TODAY, [], new Set())).toEqual([]);
  });

  it('removes acknowledged ids', () => {
    const tasks = [
      task({ id: 1, dueDate: '2026-06-14' }),
      task({ id: 2, dueDate: '2026-06-16' }),
    ];

    const items = toNotifications(
      tasks,
      TODAY,
      BOTH,
      new Set(['overdue:1:2026-06-14']),
    );

    expect(items.map((item) => item.id)).toEqual(['due_soon:2:2026-06-16']);
  });

  it('does not hide a task whose due date changed after ack', () => {
    const items = toNotifications(
      [task({ id: 1, dueDate: '2026-06-16' })],
      TODAY,
      BOTH,
      new Set(['due_soon:1:2026-06-15']),
    );

    expect(items).toHaveLength(1);
  });

  it('sorts by due date, then by task id', () => {
    const items = toNotifications(
      [
        task({ id: 5, dueDate: '2026-06-17' }),
        task({ id: 3, dueDate: '2026-06-16' }),
        task({ id: 2, dueDate: '2026-06-16' }),
        task({ id: 9, dueDate: '2026-06-01' }),
      ],
      TODAY,
      BOTH,
      new Set(),
    );

    expect(items.map((item) => item.taskId)).toEqual([9, 2, 3, 5]);
  });

  it('builds the id as type:taskId:dueDate and fills all fields', () => {
    const [item] = toNotifications(
      [task({ id: 7, title: 'Pay', dueDate: '2026-06-14', listName: 'Home' })],
      TODAY,
      BOTH,
      new Set(),
    );

    expect(item).toEqual({
      id: 'overdue:7:2026-06-14',
      type: 'overdue',
      taskId: 7,
      taskTitle: 'Pay',
      listId: 10,
      listName: 'Home',
      dueDate: '2026-06-14',
    });
    expect(notificationId('due_soon', 3, '2026-06-16')).toBe(
      'due_soon:3:2026-06-16',
    );
  });
});
