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
  linkedSignal,
  untracked,
  type Signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router } from '@angular/router';
import type { Task, TaskList, TaskQuery, TaskStatus } from '@vk-todo/shared';
import { todayIsoDate } from '../../../core/dates';
import { ListsStore } from '../../../core/lists.store';
import { openConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { openTaskDialog } from '../task-dialog/task-dialog';
import { TaskFilters } from '../task-filters/task-filters';
import { TaskItem } from '../task-item/task-item';
import {
  hasFilters,
  parseTaskQuery,
  toApiParams,
  toQueryParams,
} from '../task-query';
import { TasksApi } from '../tasks-api';

const TOAST_DURATION_MS = 5000;
// Как ParseIdPipe на сервере: только десятичная запись без ведущих нулей.
const LIST_ID = /^[1-9]\d*$/;

// Маршруты /lists/:listId и /tasks (spec 9.1, 9.3, 9.4, 9.6): задачи
// списка или всех списков («All tasks»), поиск и фильтры в
// query-параметрах, New task, быстрая смена статуса, редактирование и
// удаление.
@Component({
  imports: [
    EmptyState,
    MatButton,
    MatIcon,
    MatProgressBar,
    TaskFilters,
    TaskItem,
  ],
  selector: 'app-task-list-page',
  styleUrl: './task-list-page.scss',
  templateUrl: './task-list-page.html',
})
export class TaskListPage {
  // Режим из data маршрута: list — /lists/:listId, all — /tasks
  // («All tasks»).
  readonly mode = input<'list' | 'all'>('list');
  // Параметр маршрута :listId (withComponentInputBinding). В режиме all не
  // читается: туда мог попасть query-параметр ?listId=.
  readonly listId = input<string>();
  // Фильтры из query-параметров (spec 9.1). Из адреса может прийти что
  // угодно, в том числе массив при повторённом параметре: разбирает
  // parseTaskQuery().
  readonly q = input<unknown>();
  readonly status = input<unknown>();
  readonly priority = input<unknown>();
  readonly due = input<unknown>();

  private readonly store = inject(ListsStore);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(TasksApi);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);

  // От этой даты считается просрочка в строках задач.
  readonly today: string = todayIsoDate();

  readonly allTasks: Signal<boolean> = computed(() => this.mode() === 'all');

  // id из адреса. /lists/01 и /lists/0x1 — несуществующий список, а не
  // список 1: иначе он открылся бы без подсветки в боковой панели.
  private readonly listNumber: Signal<number | null> = computed(() => {
    if (this.allTasks()) {
      return null;
    }

    const param = this.listId();

    return param !== undefined && LIST_ID.test(param) ? Number(param) : null;
  });

  readonly list: Signal<TaskList | undefined> = computed(() => {
    const id = this.listNumber();

    return this.store.lists().find((list) => list.id === id);
  });

  // Заголовок страницы. Нет его — список ещё не найден, страница пустая.
  readonly title: Signal<string | undefined> = computed(() =>
    this.allTasks() ? 'All tasks' : this.list()?.name,
  );

  // Названия списков для строк задач — только в «All tasks» (spec 9.3).
  readonly listNames: Signal<ReadonlyMap<number, string> | null> = computed(
    () =>
      this.allTasks()
        ? new Map(this.store.lists().map((list) => [list.id, list.name]))
        : null,
  );

  // В «All tasks» задачу некуда создать, пока нет ни одного списка.
  readonly canCreate: Signal<boolean> = computed(
    () => !this.allTasks() || this.store.lists().length > 0,
  );
  // «All tasks» у пользователя без списков. Только после загрузки списков:
  // иначе пустой ответ /api/tasks, пришедший раньше, на миг показал бы
  // «Create a list first» и пользователю со списками.
  readonly noLists: Signal<boolean> = computed(
    () =>
      this.allTasks() && this.store.loaded() && this.store.lists().length === 0,
  );

  readonly query: Signal<TaskQuery> = computed(() =>
    parseTaskQuery({
      q: this.q(),
      status: this.status(),
      priority: this.priority(),
      due: this.due(),
    }),
  );
  // Задан поиск или фильтр: тогда пустой результат — «No tasks match».
  readonly filtered: Signal<boolean> = computed(() => hasFilters(this.query()));

  // Адрес — только из числового id списка из store, не из параметра
  // маршрута (архитектура 3.2); пока списка нет, запроса нет. «All tasks»
  // грузится сразу. Отдельный computed со строкой: при переименовании или
  // обновлении счётчиков список в store новый, а строка та же — лишнего
  // запроса не будет.
  private readonly tasksUrl: Signal<string | undefined> = computed(() => {
    if (this.allTasks()) {
      return this.api.tasksUrl();
    }

    const list = this.list();

    return list ? this.api.tasksUrl(list.id) : undefined;
  });

  // Задачи по фильтрам; новый набор фильтров — новый запрос.
  readonly tasks = httpResource<Task[]>(() => {
    const url = this.tasksUrl();

    return url ? { url, params: toApiParams(this.query()) } : undefined;
  });

  // Что показывать в списке. При смене фильтров httpResource сбрасывает
  // значение до ответа — без этого список пропадал бы на время каждого
  // поиска. Пока грузится новая выдача того же списка, видна прежняя; при
  // переходе к другому списку прежняя не показывается.
  readonly visibleTasks = linkedSignal<
    { url: string | undefined; tasks: Task[] | undefined },
    Task[] | undefined
  >({
    source: () => ({
      url: this.tasksUrl(),
      tasks: this.tasks.hasValue() ? this.tasks.value() : undefined,
    }),
    computation: (source, previous) =>
      source.tasks ??
      (previous && previous.source.url === source.url
        ? previous.value
        : undefined),
  });

  // id списка, который уже был показан на странице. Если он пропал из
  // store, его удалили через боковую панель — уходим без сообщения.
  private shownListId: number | null = null;

  constructor() {
    // Списка с таким id нет (чужой, удалённый или выдуманный адрес) —
    // сообщение и переход на / (spec 9.1). Ждём первой загрузки списков,
    // иначе при обновлении страницы список «не найдётся» раньше времени.
    // В «All tasks» списка нет и искать нечего.
    effect(() => {
      if (this.allTasks()) {
        return;
      }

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

  // В «All tasks» список выбирается в диалоге.
  async createTask(): Promise<void> {
    if (!this.canCreate()) {
      return;
    }

    const list = this.list();
    if (!this.allTasks() && !list) {
      return;
    }

    const saved = await openTaskDialog(this.dialog, { listId: list?.id });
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

  // Новые фильтры — в адрес; задачи загрузятся по изменению inputs.
  // replaceUrl: «Назад» уводит со страницы, а не перебирает фильтры.
  changeQuery(query: TaskQuery): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toQueryParams(query),
      replaceUrl: true,
    });
  }

  resetFilters(): void {
    this.changeQuery({});
  }

  // После любого изменения: задачи заново с сервера (порядок считает он,
  // spec 7.4) и тихое обновление списков ради счётчиков в боковой панели.
  private reload(): void {
    this.tasks.reload();
    void this.store.refresh();
  }
}
