import {
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
  type Signal,
} from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import type { TaskList } from '@vk-todo/shared';
import { ListsStore } from '../../../core/lists.store';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';

const TOAST_DURATION_MS = 5000;

// Маршрут /lists/:listId. В F2 — заготовка: название списка и пустое
// состояние. Задачи, кнопку New task и фильтры добавят F3 и F4.
@Component({
  imports: [EmptyState],
  selector: 'app-task-list-page',
  styleUrl: './task-list-page.scss',
  templateUrl: './task-list-page.html',
})
export class TaskListPage {
  // Параметр маршрута :listId (withComponentInputBinding).
  readonly listId = input.required<string>();

  private readonly store = inject(ListsStore);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  readonly list: Signal<TaskList | undefined> = computed(() => {
    const id = Number(this.listId());

    return this.store.lists().find((list) => list.id === id);
  });

  // id списка, который уже был показан на странице. Если он пропал из
  // store, его удалили через боковую панель — уходим без сообщения.
  private shownListId: number | null = null;

  constructor() {
    // Списка с таким id нет (чужой, удалённый или выдуманный адрес) —
    // сообщение и переход на / (spec 9.1). Ждём первой загрузки списков,
    // иначе при обновлении страницы список «не найдётся» раньше времени.
    effect(() => {
      const list = this.list();
      if (list) {
        this.shownListId = list.id;
        return;
      }
      if (!this.store.loaded()) {
        return;
      }

      const wasDeleted = this.shownListId === Number(this.listId());
      untracked(() => {
        if (!wasDeleted) {
          this.snackBar.open('List not found', 'Close', {
            duration: TOAST_DURATION_MS,
          });
        }
        void this.router.navigateByUrl('/');
      });
    });
  }
}
