import { Component, computed, inject, type Signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import {
  NotificationsSocket,
  type ConnectionStatus as Status,
} from '../../core/notifications-socket';

interface StatusView {
  label: string;
  icon: string;
}

const VIEWS: Record<Status, StatusView> = {
  connecting: { label: 'Connecting…', icon: 'sync' },
  live: { label: 'Live', icon: 'wifi' },
  reconnecting: { label: 'Reconnecting…', icon: 'wifi_off' },
};

@Component({
  imports: [MatIcon],
  selector: 'app-connection-status',
  styleUrl: './connection-status.scss',
  templateUrl: './connection-status.html',
})
export class ConnectionStatus {
  private readonly socket = inject(NotificationsSocket);

  readonly status: Signal<Status> = this.socket.status;
  readonly view: Signal<StatusView> = computed(() => VIEWS[this.status()]);
}
