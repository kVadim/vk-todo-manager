import {
  HttpErrorResponse,
  HttpStatusCode,
  httpResource,
} from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
  type Signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import type { Task, TaskList, TaskStatus } from '@vk-todo/shared';
import { todayIsoDate } from '../../../core/dates';
import { ListsStore } from '../../../core/lists.store';
import { openConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { openTaskDialog } from '../task-dialog/task-dialog';
import { TaskItem } from '../task-item/task-item';
import { TasksApi } from '../tasks-api';

const TOAST_DURATION_MS = 5000;
// Как ParseIdPipe на сервере: только десятичная запись без ведущих нулей.
const LIST_ID = /^[1-9]\d*$/;

// Маршрут /lists/:listId (spec 9.1, 9.3, 9.6): задачи списка, New task,
// быстрая смена статуса, редактирование и удаление. Фильтры и поиск — F4.
@Component({
  imports: [EmptyState, MatButton, MatIcon, MatProgressBar, TaskItem],
  selector: 'app-task-list-page',
  styleUrl: './task-list-page.scss',
  templateUrl: './task-list-page.html',
})
export class TaskListPage {
  // Параметр маршрута :listId (withComponentInputBinding).
  readonly listId = input.required<string>();

  private readonly store = inject(ListsStore);
  private readonly api = inject(TasksApi);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);

  // От этой даты считается просрочка в строках задач.
  readonly today: string = todayIsoDate();

  // id из адреса. /lists/01 и /lists/0x1 — несуществующий список, а не
  // список 1: иначе он открылся бы без подсветки в боковой панели.
  private readonly listNumber: Signal<number | null> = computed(() => {
    const param = this.listId();

    return LIST_ID.test(param) ? Number(param) : null;
  });

  readonly list: Signal<TaskList | undefined> = computed(() => {
    const id = this.listNumber();

    return this.store.lists().find((list) => list.id === id);
  });

  // Задачи списка. Адрес — только из числового id списка из store, не из
  // параметра маршрута (архитектура 3.2); пока списка нет, запроса нет.
  // Строка адреса не меняется при переименовании или обновлении счётчиков —
  // лишних запросов не будет.
  readonly tasks = httpResource<Task[]>(() => {
    const list = this.list();

    return list ? this.api.tasksUrl(list.id) : undefined;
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

      const id = this.listNumber();
      const wasDeleted = id !== null && this.shownListId === id;
      untracked(() => {
        if (!wasDeleted) {
          this.snackBar.open('List not found', 'Close', {
            duration: TOAST_DURATION_MS,
          });
        }
        void this.router.navigateByUrl('/');
      });
    });

    // Сервер ответил 404 — список удалили в другой вкладке. Toast уже
    // показал interceptor; после обновления списков store его не найдёт, и
    // эффект выше уведёт на /.
    effect(() => {
      const error = this.tasks.error();
      if (
        error instanceof HttpErrorResponse &&
        error.status === HttpStatusCode.NotFound
      ) {
        untracked(() => void this.store.refresh());
      }
    });
  }

  async createTask(): Promise<void> {
    const list = this.list();
    if (!list) {
      return;
    }

    const saved = await openTaskDialog(this.dialog, { listId: list.id });
    if (saved) {
      this.reload();
    }
  }

  async editTask(task: Task): Promise<void> {
    const saved = await openTaskDialog(this.dialog, {
      listId: task.listId,
      task,
    });
    if (saved) {
      this.reload();
    }
  }

  // Быстрая смена статуса (spec 9.3). Перезагрузка и при ошибке: выбор в
  // строке вернётся к значению с сервера (toast покажет interceptor).
  async changeStatus(task: Task, status: TaskStatus): Promise<void> {
    try {
      await this.api.update(task.id, { status });
    } catch {
      // Toast уже показан interceptor'ом.
    }
    this.reload();
  }

  async deleteTask(task: Task): Promise<void> {
    const confirmed = await openConfirmDialog(this.dialog, {
      title: `Delete "${task.title}"?`,
      message: 'The task will be deleted. This cannot be undone.',
      confirmLabel: 'Delete',
    });
    if (!confirmed) {
      return;
    }

    try {
      await this.api.remove(task.id);
    } catch {
      // Toast уже показан interceptor'ом.
    }
    this.reload();
  }

  retry(): void {
    this.tasks.reload();
  }

  // После любого изменения: задачи заново с сервера (порядок считает он,
  // spec 7.4) и тихое обновление списков ради счётчиков в боковой панели.
  private reload(): void {
    this.tasks.reload();
    void this.store.refresh();
  }
}
