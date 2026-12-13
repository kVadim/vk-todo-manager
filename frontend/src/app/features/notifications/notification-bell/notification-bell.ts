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

// Панель — под кнопкой, правым краем к её правому краю; не помещается —
// над кнопкой.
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

// Колокольчик со счётчиком (spec 9.2, 9.5). Панель — на CDK Overlay, а не
// MatMenu: в ней переключатели и выбор, а меню закрывается по клику.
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

  // read: ElementRef — на кнопке компонент MatIconButton, и без read ссылка
  // #button вернула бы его экземпляр, а не DOM-элемент.
  private readonly button = viewChild.required('button', {
    read: ElementRef<HTMLButtonElement>,
  });

  toggle(): void {
    this.open.update((open) => !open);
  }

  // Закрыть и вернуть фокус на кнопку, если панель была открыта.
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
