import type { Task } from '../generated/prisma/client.js';
import { compareTasks } from './task-order.js';

let nextId = 1;

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: nextId++,
  listId: 1,
  userId: 1,
  title: 'Task',
  description: '',
  status: 'TODO',
  priority: 'MEDIUM',
  dueDate: null,
  searchText: 'task\n',
  createdAt: new Date('2026-01-01T10:00:00Z'),
  updatedAt: new Date('2026-01-01T10:00:00Z'),
  ...overrides,
});

// Порядок задач списка (spec 7.4): не DONE, срок, приоритет, создание, id.
describe('compareTasks', () => {
  it('puts DONE tasks after open ones even with an earlier due date', () => {
    const done = makeTask({ status: 'DONE', dueDate: '2026-01-01' });
    const open = makeTask({ status: 'IN_PROGRESS', dueDate: '2026-12-31' });

    expect(compareTasks(open, done)).toBeLessThan(0);
    expect(compareTasks(done, open)).toBeGreaterThan(0);
  });

  it('orders by due date ascending', () => {
    const early = makeTask({ dueDate: '2026-03-01' });
    const late = makeTask({ dueDate: '2026-03-02' });

    expect(compareTasks(early, late)).toBeLessThan(0);
    expect(compareTasks(late, early)).toBeGreaterThan(0);
  });

  it('puts tasks without a due date last', () => {
    const dated = makeTask({ dueDate: '2099-12-31' });
    const undated = makeTask({ dueDate: null });

    expect(compareTasks(dated, undated)).toBeLessThan(0);
    expect(compareTasks(undated, dated)).toBeGreaterThan(0);
  });

  it('orders priority HIGH, MEDIUM, LOW at an equal due date', () => {
    const high = makeTask({ priority: 'HIGH' });
    const medium = makeTask({ priority: 'MEDIUM' });
    const low = makeTask({ priority: 'LOW' });

    const sorted = [low, medium, high].sort(compareTasks);

    expect(sorted).toEqual([high, medium, low]);
  });

  it('puts an unknown priority after LOW', () => {
    const low = makeTask({ priority: 'LOW' });
    const unknown = makeTask({ priority: 'URGENT' });

    expect(compareTasks(low, unknown)).toBeLessThan(0);
  });

  it('orders by creation time when the rest is equal', () => {
    const older = makeTask({ createdAt: new Date('2026-01-01T10:00:00Z') });
    const newer = makeTask({ createdAt: new Date('2026-01-01T10:00:05Z') });

    expect(compareTasks(older, newer)).toBeLessThan(0);
    expect(compareTasks(newer, older)).toBeGreaterThan(0);
  });

  it('orders by id when the creation time is equal', () => {
    const first = makeTask({ id: 10 });
    const second = makeTask({ id: 11 });

    expect(compareTasks(first, second)).toBeLessThan(0);
    expect(compareTasks(second, first)).toBeGreaterThan(0);
  });

  it('returns 0 for the same task', () => {
    const task = makeTask();

    expect(compareTasks(task, task)).toBe(0);
  });

  it('sorts a mixed set into the spec order', () => {
    const doneEarly = makeTask({ status: 'DONE', dueDate: '2026-01-01' });
    const undatedHigh = makeTask({ priority: 'HIGH' });
    const lateLow = makeTask({ dueDate: '2026-05-01', priority: 'LOW' });
    const earlyLow = makeTask({ dueDate: '2026-04-01', priority: 'LOW' });
    const earlyHigh = makeTask({ dueDate: '2026-04-01', priority: 'HIGH' });

    const sorted = [doneEarly, undatedHigh, lateLow, earlyLow, earlyHigh].sort(
      compareTasks,
    );

    expect(sorted).toEqual([
      earlyHigh,
      earlyLow,
      lateLow,
      undatedHigh,
      doneEarly,
    ]);
  });
});
