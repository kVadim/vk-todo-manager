import type { NotificationItem } from '@vk-todo/shared';
import { notificationText, summaryText } from './notification-text';

function item(
  type: NotificationItem['type'],
  taskId: number,
): NotificationItem {
  return {
    id: `${type}:${taskId}:2026-12-14`,
    type,
    taskId,
    taskTitle: `Task ${taskId}`,
    listId: 1,
    listName: 'Home',
    dueDate: '2026-12-14',
  };
}

// Тексты уведомлений (spec 9.5).
describe('notification text', () => {
  const today = '2026-12-10';

  it('summarizes both types and omits the empty ones', () => {
    const items = [
      item('due_soon', 1),
      item('overdue', 2),
      item('due_soon', 3),
      item('due_soon', 4),
      item('overdue', 5),
    ];

    expect(summaryText(items)).toBe('2 overdue, 3 due soon');
    expect(summaryText([item('due_soon', 1)])).toBe('1 due soon');
    expect(summaryText([])).toBe('');
  });

  it('shows the title for an overdue notification', () => {
    expect(notificationText(item('overdue', 1), today)).toBe('Overdue: Task 1');
  });

  it('shows the title and the date for a due soon notification', () => {
    expect(notificationText(item('due_soon', 2), today)).toBe(
      'Due soon: Task 2, Dec 14',
    );
  });
});
