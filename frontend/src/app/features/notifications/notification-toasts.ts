import { inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { Subscription } from 'rxjs';
import { todayIsoDate } from '../../core/dates';
import {
  NotificationsSocket,
  type NotificationsBatch,
} from '../../core/notifications-socket';
import { notificationText, summaryText } from './notification-text';

// Отдельных toast подряд не больше трёх, остальные — одной сводкой
// (spec 9.5).
export const MAX_SEPARATE_TOASTS = 3;
const TOAST_DURATION_MS = 5000;

// Toast по наборам уведомлений (spec 9.5). MatSnackBar показывает одно
// сообщение за раз, поэтому toast'ы идут очередью: следующий открывается,
// когда закрылся предыдущий. Shell запускает при создании и
// останавливает при уничтожении.
@Injectable({ providedIn: 'root' })
export class NotificationToasts {
  private readonly socket = inject(NotificationsSocket);
  private readonly snackBar = inject(MatSnackBar);

  // Id уведомлений, о которых уже сказали, — до выхода из приложения.
  private readonly seen = new Set<string>();
  private readonly queue: string[] = [];
  private showing = false;
  private firstBatchDone = false;
  private subscription: Subscription | undefined;

  start(): void {
    this.stop();
    this.subscription = this.socket.batches.subscribe((batch) =>
      this.onBatch(batch),
    );
  }

  stop(): void {
    this.subscription?.unsubscribe();
    this.subscription = undefined;
    this.seen.clear();
    this.queue.length = 0;
    this.firstBatchDone = false;
  }

  // Первый набор после входа — одна сводка. Следующие, в том числе после
  // переподключения, — toast на каждое уведомление с новым id: сводка
  // после каждого обрыва сети повторяла бы то, что пользователь уже видел.
  private onBatch(batch: NotificationsBatch): void {
    const fresh = batch.items.filter((item) => !this.seen.has(item.id));
    batch.items.forEach((item) => this.seen.add(item.id));

    if (!this.firstBatchDone) {
      this.firstBatchDone = true;
      if (batch.items.length > 0) {
        this.enqueue(summaryText(batch.items));
      }
      return;
    }

    const today = todayIsoDate();
    fresh
      .slice(0, MAX_SEPARATE_TOASTS)
      .forEach((item) => this.enqueue(notificationText(item, today)));

    const rest = fresh.slice(MAX_SEPARATE_TOASTS);
    if (rest.length > 0) {
      this.enqueue(`And ${rest.length} more: ${summaryText(rest)}`);
    }
  }

  private enqueue(text: string): void {
    this.queue.push(text);
    if (!this.showing) {
      this.showNext();
    }
  }

  private showNext(): void {
    const text = this.queue.shift();
    if (text === undefined) {
      this.showing = false;
      return;
    }

    this.showing = true;
    this.snackBar
      .open(text, 'Close', { duration: TOAST_DURATION_MS })
      .afterDismissed()
      .subscribe(() => this.showNext());
  }
}
