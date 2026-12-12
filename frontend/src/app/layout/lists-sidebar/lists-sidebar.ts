import { Component, inject, type Signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import {
  MatMenu,
  MatMenuContent,
  MatMenuItem,
  MatMenuTrigger,
} from '@angular/material/menu';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import type { TaskList } from '@vk-todo/shared';
import { ListsStore } from '../../core/lists.store';
import { openConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { openListDialog } from '../list-dialog/list-dialog';

// Боковая панель со списками (spec 9.2): ссылки на списки, New list и
// меню Rename / Delete у каждого. Пока идёт загрузка — полоса прогресса,
// при ошибке — кнопка Retry (spec 9.6).
@Component({
  imports: [
    MatButton,
    MatIcon,
    MatIconButton,
    MatMenu,
    MatMenuContent,
    MatMenuItem,
    MatMenuTrigger,
    MatProgressBar,
    RouterLink,
    RouterLinkActive,
  ],
  selector: 'app-lists-sidebar',
  styleUrl: './lists-sidebar.scss',
  templateUrl: './lists-sidebar.html',
})
export class ListsSidebar {
  private readonly store = inject(ListsStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  readonly lists: Signal<TaskList[]> = this.store.lists;
  readonly loading: Signal<boolean> = this.store.loading;
  readonly error: Signal<boolean> = this.store.error;

  retry(): void {
    void this.store.load();
  }

  // После создания — сразу на новый список.
  async create(): Promise<void> {
    const list = await openListDialog(this.dialog);
    if (list) {
      await this.router.navigate(['/lists', list.id]);
    }
  }

  async rename(list: TaskList): Promise<void> {
    await openListDialog(this.dialog, list);
  }

  // Удаление только после подтверждения (spec 9.3). Если удалён открытый
  // список, страница списка сама уйдёт на / (TaskListPage). Ошибку запроса
  // показывает interceptor, список тогда остаётся на месте.
  async confirmDelete(list: TaskList): Promise<void> {
    const confirmed = await openConfirmDialog(this.dialog, {
      title: `Delete "${list.name}"?`,
      message: 'The list will be deleted. This cannot be undone.',
      confirmLabel: 'Delete',
    });
    if (!confirmed) {
      return;
    }

    try {
      await this.store.remove(list.id);
    } catch {
      // Toast уже показан interceptor'ом.
    }
  }
}
