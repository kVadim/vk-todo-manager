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
import { ListsSidebar } from '../lists-sidebar/lists-sidebar';
import { UserMenu } from '../user-menu/user-menu';

// Оболочка приложения после входа (spec 9.2): шапка, боковая панель со
// списками и основная область. Дальше наполняется в F4, F5, F6.
@Component({
  imports: [
    ListsSidebar,
    MatIcon,
    MatSidenav,
    MatSidenavContainer,
    MatSidenavContent,
    MatToolbar,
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

  // Оболочка живёт, пока пользователь вошёл: при создании загружает
  // списки, при уничтожении (выход, 401 → /login) очищает их и закрывает
  // открытые диалоги — сами они закрываются только при навигации по
  // истории браузера, а не при router.navigateByUrl.
  constructor() {
    void this.listsStore.load();
    inject(DestroyRef).onDestroy(() => {
      this.listsStore.reset();
      this.dialog.closeAll();
    });
  }
}
