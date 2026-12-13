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
const LIST_ID = /^[1-9]\d*$/;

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
  readonly mode = input<'list' | 'all'>('list');
  readonly listId = input<string>();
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

  readonly today: string = todayIsoDate();

  readonly allTasks: Signal<boolean> = computed(() => this.mode() === 'all');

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

  readonly title: Signal<string | undefined> = computed(() =>
    this.allTasks() ? 'All tasks' : this.list()?.name,
  );

  readonly listNames: Signal<ReadonlyMap<number, string> | null> = computed(
    () =>
      this.allTasks()
        ? new Map(this.store.lists().map((list) => [list.id, list.name]))
        : null,
  );

  readonly canCreate: Signal<boolean> = computed(
    () => !this.allTasks() || this.store.lists().length > 0,
  );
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
  readonly filtered: Signal<boolean> = computed(() => hasFilters(this.query()));

  private readonly tasksUrl: Signal<string | undefined> = computed(() => {
    if (this.allTasks()) {
      return this.api.tasksUrl();
    }

    const list = this.list();

    return list ? this.api.tasksUrl(list.id) : undefined;
  });

  readonly tasks = httpResource<Task[]>(() => {
    const url = this.tasksUrl();

    return url ? { url, params: toApiParams(this.query()) } : undefined;
  });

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

  private shownListId: number | null = null;

  constructor() {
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

  async changeStatus(task: Task, status: TaskStatus): Promise<void> {
    try {
      await this.api.update(task.id, { status });
    } catch {
      // The interceptor has already shown a toast.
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
      // The interceptor has already shown a toast.
    }
    this.reload();
  }

  retry(): void {
    this.tasks.reload();
  }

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

  private reload(): void {
    this.tasks.reload();
    void this.store.refresh();
  }
}
