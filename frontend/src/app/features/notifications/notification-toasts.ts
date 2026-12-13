import { inject, Injectable } from '@angular/core';
import {
  MatSnackBar,
  type MatSnackBarRef,
  type TextOnlySnackBar,
} from '@angular/material/snack-bar';
import type { Subscription } from 'rxjs';
import { todayIsoDate } from '../../core/dates';
import {
  NotificationsSocket,
  type NotificationsBatch,
} from '../../core/notifications-socket';
import { notificationText, summaryText } from './notification-text';

export const MAX_SEPARATE_TOASTS = 3;
const TOAST_DURATION_MS = 5000;

@Injectable({ providedIn: 'root' })
export class NotificationToasts {
  private readonly socket = inject(NotificationsSocket);
  private readonly snackBar = inject(MatSnackBar);

  private readonly seen = new Set<string>();
  private readonly queue: string[] = [];
  private showing = false;
  private firstBatchDone = false;
  private subscription: Subscription | undefined;
  private current: MatSnackBarRef<TextOnlySnackBar> | undefined;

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
    this.current?.dismiss();
  }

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
      this.current = undefined;
      return;
    }

    this.showing = true;
    this.current = this.snackBar.open(text, 'Close', {
      duration: TOAST_DURATION_MS,
    });
    this.current.afterDismissed().subscribe(() => this.showNext());
  }
}
