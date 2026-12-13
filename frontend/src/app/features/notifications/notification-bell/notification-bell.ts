import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  type ConnectedPosition,
} from '@angular/cdk/overlay';
import {
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
  type Signal,
} from '@angular/core';
import { MatBadge } from '@angular/material/badge';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { NotificationsSocket } from '../../../core/notifications-socket';
import { NotificationPanel } from '../notification-panel/notification-panel';

const PANEL_POSITIONS: ConnectedPosition[] = [
  {
    originX: 'end',
    originY: 'bottom',
    overlayX: 'end',
    overlayY: 'top',
    offsetY: 8,
  },
  {
    originX: 'end',
    originY: 'top',
    overlayX: 'end',
    overlayY: 'bottom',
    offsetY: -8,
  },
];

@Component({
  imports: [
    CdkConnectedOverlay,
    CdkOverlayOrigin,
    MatBadge,
    MatIcon,
    MatIconButton,
    NotificationPanel,
  ],
  selector: 'app-notification-bell',
  templateUrl: './notification-bell.html',
})
export class NotificationBell {
  private readonly socket = inject(NotificationsSocket);

  readonly positions = PANEL_POSITIONS;

  readonly open = signal(false);

  readonly count: Signal<number> = computed(
    () => this.socket.notifications().length,
  );

  private readonly button = viewChild.required('button', {
    read: ElementRef<HTMLButtonElement>,
  });

  toggle(): void {
    this.open.update((open) => !open);
  }

  close(): void {
    if (!this.open()) {
      return;
    }

    this.open.set(false);
    this.button().nativeElement.focus();
  }

  onOverlayKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    }
  }
}
