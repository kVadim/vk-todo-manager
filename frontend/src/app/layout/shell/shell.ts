import { Component, DestroyRef, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import {
  MatSidenav,
  MatSidenavContainer,
  MatSidenavContent,
} from '@angular/material/sidenav';
import { MatToolbar } from '@angular/material/toolbar';
import { RouterOutlet } from '@angular/router';
import { ListsStore } from '../../core/lists.store';
import { NotificationsSocket } from '../../core/notifications-socket';
import { NotificationBell } from '../../features/notifications/notification-bell/notification-bell';
import { NotificationToasts } from '../../features/notifications/notification-toasts';
import { ConnectionStatus } from '../connection-status/connection-status';
import { ListsSidebar } from '../lists-sidebar/lists-sidebar';
import { UserMenu } from '../user-menu/user-menu';

// Оболочка приложения после входа (spec 9.2): шапка с индикатором
// соединения и уведомлениями, боковая панель со списками и основная
// область. Узкий экран — F6.
@Component({
  imports: [
    ConnectionStatus,
    ListsSidebar,
    MatIcon,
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
  }
}
