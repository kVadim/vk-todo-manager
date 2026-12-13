import { TestBed } from '@angular/core/testing';
import {
  MatSnackBar,
  type MatSnackBarConfig,
  type MatSnackBarDismiss,
} from '@angular/material/snack-bar';
import type { NotificationItem } from '@vk-todo/shared';
import { Subject, type Observable } from 'rxjs';
import {
  NotificationsSocket,
  type NotificationsBatch,
} from '../../core/notifications-socket';
import { NotificationToasts } from './notification-toasts';

function overdue(taskId: number): NotificationItem {
  return {
    id: `overdue:${taskId}:2020-01-01`,
    type: 'overdue',
    taskId,
    taskTitle: `Task ${taskId}`,
    listId: 1,
    listName: 'Home',
    dueDate: '2020-01-01',
  };
}

describe('NotificationToasts', () => {
  const batches = new Subject<NotificationsBatch>();
  const snackBar = {
    open: vi.fn<
      (
        message: string,
        action: string,
        config: MatSnackBarConfig,
      ) => {
        afterDismissed: () => Observable<MatSnackBarDismiss>;
        dismiss: () => void;
      }
    >(),
  };
  let dismissals: Subject<MatSnackBarDismiss>[];
  let dismissCalls: number;
  let toasts: NotificationToasts;

  function dismiss(index: number): void {
    dismissals[index].next({ dismissedByAction: false });
  }

  function texts(): unknown[] {
    return snackBar.open.mock.calls.map((call) => call[0]);
  }

  beforeEach(() => {
    dismissals = [];
    dismissCalls = 0;
    snackBar.open.mockReset();
    snackBar.open.mockImplementation(() => {
      const dismissed = new Subject<MatSnackBarDismiss>();
      dismissals.push(dismissed);

      return {
        afterDismissed: () => dismissed,
        dismiss: () => {
          dismissCalls++;
          dismissed.next({ dismissedByAction: false });
        },
      };
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: NotificationsSocket, useValue: { batches } },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    toasts = TestBed.inject(NotificationToasts);
    toasts.start();
  });

  afterEach(() => {
    toasts.stop();
  });

  it('shows one summary toast for the first batch', () => {
    batches.next({ reason: 'connect', items: [overdue(1), overdue(2)] });

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      '2 overdue',
      'Close',
      expect.objectContaining({ duration: 5000 }),
    );
  });

  it('shows no toast for an empty first batch', () => {
    batches.next({ reason: 'connect', items: [] });

    expect(snackBar.open).not.toHaveBeenCalled();
  });

  it('queues separate toasts until the previous one is dismissed', () => {
    batches.next({ reason: 'connect', items: [] });

    batches.next({ reason: 'interval', items: [overdue(1), overdue(2)] });
    expect(texts()).toEqual(['Overdue: Task 1']);

    dismiss(0);
    expect(texts()).toEqual(['Overdue: Task 1', 'Overdue: Task 2']);
  });

  it('groups the notifications over three into one toast', () => {
    batches.next({ reason: 'connect', items: [] });

    batches.next({
      reason: 'interval',
      items: [1, 2, 3, 4, 5].map(overdue),
    });
    [0, 1, 2].forEach(dismiss);

    expect(texts()).toEqual([
      'Overdue: Task 1',
      'Overdue: Task 2',
      'Overdue: Task 3',
      'And 2 more: 2 overdue',
    ]);
  });

  it('does not repeat toasts for the seen ids after a reconnect', () => {
    batches.next({ reason: 'connect', items: [overdue(1)] });
    dismiss(0);

    batches.next({ reason: 'connect', items: [overdue(1)] });
    expect(snackBar.open).toHaveBeenCalledTimes(1);

    batches.next({ reason: 'connect', items: [overdue(1), overdue(2)] });
    expect(texts()).toEqual(['1 overdue', 'Overdue: Task 2']);
  });

  it('shows a summary again for the first batch after restart', () => {
    batches.next({ reason: 'connect', items: [overdue(1)] });
    dismiss(0);

    toasts.start();
    batches.next({ reason: 'connect', items: [overdue(1)] });

    expect(texts()).toEqual(['1 overdue', '1 overdue']);
  });

  it('closes the open toast and drops the queue when stopped', () => {
    batches.next({ reason: 'connect', items: [] });
    batches.next({ reason: 'interval', items: [overdue(1), overdue(2)] });

    toasts.stop();

    expect(dismissCalls).toBe(1);
    expect(texts()).toEqual(['Overdue: Task 1']);
  });
});
