import { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  DestroyRef,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import {
  MatSidenav,
  MatSidenavContainer,
  MatSidenavContent,
} from '@angular/material/sidenav';
import { MatToolbar } from '@angular/material/toolbar';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ListsStore } from '../../core/lists.store';
import { NotificationsSocket } from '../../core/notifications-socket';
import { NotificationBell } from '../../features/notifications/notification-bell/notification-bell';
import { NotificationToasts } from '../../features/notifications/notification-toasts';
import { ConnectionStatus } from '../connection-status/connection-status';
import { ListsSidebar } from '../lists-sidebar/lists-sidebar';
import { UserMenu } from '../user-menu/user-menu';

const NARROW_SCREEN = '(width < 768px)';

@Component({
  imports: [
    ConnectionStatus,
    ListsSidebar,
    MatIcon,
    MatIconButton,
    MatSidenav,
    MatSidenavContainer,
    MatSidenavContent,
    MatToolbar,
    NotificationBell,
    RouterOutlet,
    UserMenu,
  ],
  selector: 'app-shell',
  styleUrl: './shell.scss',
  templateUrl: './shell.html',
})
export class Shell {
  private readonly listsStore = inject(ListsStore);
  private readonly dialog = inject(MatDialog);
  private readonly socket = inject(NotificationsSocket);
  private readonly toasts = inject(NotificationToasts);
  private readonly breakpoints = inject(BreakpointObserver);

  readonly menuOpen = signal(false);

  readonly isNarrow: Signal<boolean> = toSignal(
    this.breakpoints.observe(NARROW_SCREEN).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched(NARROW_SCREEN) },
  );

  constructor() {
    void this.listsStore.load();
    this.toasts.start();
    this.socket.connect();
    inject(DestroyRef).onDestroy(() => {
      this.listsStore.reset();
      this.socket.disconnect();
      this.toasts.stop();
      this.dialog.closeAll();
    });

    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuOpen.set(false));
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  onSidenavOpenedChange(opened: boolean): void {
    this.menuOpen.set(this.isNarrow() && opened);
  }
}
