import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
  Component,
  computed,
  inject,
  output,
  type Signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { RouterLink } from '@angular/router';
import type {
  NotificationInterval,
  NotificationItem,
  NotificationSettings,
  NotificationType,
} from '@vk-todo/shared';
import { formatDueDate, todayIsoDate } from '../../../core/dates';
import { NotificationsSocket } from '../../../core/notifications-socket';
import {
  INTERVAL_OPTIONS,
  NOTIFICATION_TYPE_OPTIONS,
} from '../notification-text';

export interface NotificationGroup {
  type: NotificationType;
  label: string;
  items: NotificationItem[];
}

// Панель уведомлений (spec 9.5): группы Overdue и Due soon, переход к
// списку, Mark as read, Mark all as read и настройки. Набор не меняет сама:
// отправляет ack или subscribe и ждёт новый набор от сервера.
@Component({
  imports: [
    CdkTrapFocus,
    MatButton,
    MatFormField,
    MatIcon,
    MatLabel,
    MatOption,
    MatSelect,
    MatSlideToggle,
    RouterLink,
  ],
  selector: 'app-notification-panel',
  styleUrl: './notification-panel.scss',
  templateUrl: './notification-panel.html',
})
export class NotificationPanel {
  // Пользователь перешёл к списку — панель пора закрыть.
  readonly closed = output<void>();

  private readonly socket = inject(NotificationsSocket);

  readonly typeOptions = NOTIFICATION_TYPE_OPTIONS;
  readonly intervalOptions = INTERVAL_OPTIONS;
  // От этой даты считаются подписи сроков.
  readonly today: string = todayIsoDate();

  readonly notifications: Signal<NotificationItem[]> =
    this.socket.notifications;
  readonly settings: Signal<NotificationSettings | null> = this.socket.settings;
  // Группы с уведомлениями, в порядке Overdue, Due soon.
  readonly groups: Signal<NotificationGroup[]> = computed(() =>
    NOTIFICATION_TYPE_OPTIONS.map((option) => ({
      type: option.value,
      label: option.label,
      items: this.notifications().filter((item) => item.type === option.value),
    })).filter((group) => group.items.length > 0),
  );
  // Настройки меняются через WebSocket: без соединения — недоступны.
  readonly canChangeSettings: Signal<boolean> = computed(
    () => this.socket.status() === 'live' && this.settings() !== null,
  );

  dueLabel(item: NotificationItem): string {
    return formatDueDate(item.dueDate, this.today);
  }

  isTypeOn(type: NotificationType): boolean {
    return this.settings()?.types.includes(type) ?? false;
  }

  markAsRead(item: NotificationItem): void {
    this.socket.ack([item.id]);
  }

  markAllAsRead(): void {
    this.socket.ack(this.notifications().map((item) => item.id));
  }

  // Типы — в порядке групп, как их хранит сервер.
  toggleType(type: NotificationType, enabled: boolean): void {
    const settings = this.settings();
    if (!settings) {
      return;
    }

    const types = NOTIFICATION_TYPE_OPTIONS.map(
      (option) => option.value,
    ).filter((value) =>
      value === type ? enabled : settings.types.includes(value),
    );
    this.socket.subscribe({ ...settings, types });
  }

  changeInterval(intervalSec: NotificationInterval): void {
    const settings = this.settings();
    if (settings) {
      this.socket.subscribe({ ...settings, intervalSec });
    }
  }
}
