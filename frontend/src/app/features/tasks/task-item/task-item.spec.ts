import { ComponentFixture, TestBed } from '@angular/core/testing';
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
    return render(changes).componentInstance;
  }

  function render(
    changes: Partial<Task> = {},
    listName?: string,
    withTemplate = false,
  ): ComponentFixture<TaskItem> {
    if (!withTemplate) {
      TestBed.overrideComponent(TaskItem, {
        set: { template: '', imports: [] },
      });
    }
    const fixture = TestBed.createComponent(TaskItem);
    fixture.componentRef.setInput('task', { ...TASK, ...changes });
    fixture.componentRef.setInput('today', '2026-12-12');
    if (listName !== undefined) {
      fixture.componentRef.setInput('listName', listName);
    }

    return fixture;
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

  // Название списка есть только в шаблоне, поэтому здесь он настоящий.
  it('shows the list name with a hidden label when it is set', () => {
    const fixture = render({}, 'Work', true);
    TestBed.tick();

    expect(fixture.nativeElement.textContent).toContain('List:');
    expect(fixture.nativeElement.textContent).toContain('Work');
  });

  it('shows no list name by default', () => {
    const fixture = render({}, undefined, true);
    TestBed.tick();

    expect(fixture.nativeElement.textContent).not.toContain('List:');
  });
});
