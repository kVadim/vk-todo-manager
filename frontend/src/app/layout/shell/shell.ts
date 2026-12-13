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

// Узкий экран (spec 9.2): меньше 768px. Тот же порог — в @media стилей.
const NARROW_SCREEN = '(width < 768px)';

// Оболочка приложения после входа (spec 9.2): шапка с индикатором
// соединения и уведомлениями, боковая панель со списками и основная
// область. На узком экране панель выезжает поверх контента по кнопке меню.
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

  // Открыта ли панель на узком экране. На широком панель открыта всегда,
  // и этот флаг не используется.
  readonly menuOpen = signal(false);

  // initialValue — сразу верное значение, без мелькания панели при старте.
  readonly isNarrow: Signal<boolean> = toSignal(
    this.breakpoints.observe(NARROW_SCREEN).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched(NARROW_SCREEN) },
  );

  // Оболочка живёт, пока пользователь вошёл: при создании загружает
  // списки и подключает уведомления (spec 8.6), при уничтожении (выход,
  // 401 или 4401 → /login) очищает списки, отключает уведомления и
  // закрывает открытые диалоги — сами они закрываются только при
  // навигации по истории браузера, а не при router.navigateByUrl.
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

    // На узком экране панель закрывается после перехода по ссылке.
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

  // Панель закрыли сами (фон, Escape). Флаг меняется только на узком
  // экране, иначе после сужения окна панель открылась бы поверх контента.
  onSidenavOpenedChange(opened: boolean): void {
    this.menuOpen.set(this.isNarrow() && opened);
  }
}
