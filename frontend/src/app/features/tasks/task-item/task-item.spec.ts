import { TestBed } from '@angular/core/testing';
import type { Task } from '@vk-todo/shared';
import { TaskItem } from './task-item';

const TASK: Task = {
  id: 1,
  listId: 1,
  title: 'Pay rent',
  description: '',
  status: 'TODO',
  priority: 'HIGH',
  dueDate: '2026-12-10',
} as Task;

// Строка задачи (spec 9.3): просрочка считается от «сегодня» и статуса,
// подписи срока и приоритета.
describe('TaskItem', () => {
  function setup(changes: Partial<Task> = {}): TaskItem {
    TestBed.overrideComponent(TaskItem, {
      set: { template: '', imports: [] },
    });
    const fixture = TestBed.createComponent(TaskItem);
    fixture.componentRef.setInput('task', { ...TASK, ...changes });
    fixture.componentRef.setInput('today', '2026-12-12');

    return fixture.componentInstance;
  }

  it('marks an open task with a past due date as overdue', () => {
    expect(setup().isOverdue()).toBe(true);
  });

  it('does not mark a done task as overdue', () => {
    const item = setup({ status: 'DONE' });

    expect(item.isDone()).toBe(true);
    expect(item.isOverdue()).toBe(false);
  });

  it('does not mark a task due today as overdue', () => {
    expect(setup({ dueDate: '2026-12-12' }).isOverdue()).toBe(false);
  });

  it('does not mark a task without a due date as overdue', () => {
    expect(setup({ dueDate: null }).isOverdue()).toBe(false);
  });

  it('shows the due date and priority labels', () => {
    const item = setup();

    expect(item.dueLabel()).toBe('Dec 10');
    expect(item.priorityLabel()).toBe('High');
  });

  it('has no due label without a due date', () => {
    expect(setup({ dueDate: null }).dueLabel()).toBeNull();
  });
});
