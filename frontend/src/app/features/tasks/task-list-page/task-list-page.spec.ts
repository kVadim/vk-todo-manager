import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router } from '@angular/router';
import type { Task, TaskList } from '@vk-todo/shared';
import { of } from 'rxjs';
import { ListsStore } from '../../../core/lists.store';
import { TasksApi } from '../tasks-api';
import { TaskListPage } from './task-list-page';

const WORK: TaskList = { id: 1, name: 'Work', taskCount: 0, openTaskCount: 0 };
const TASK = {
  id: 7,
  listId: 1,
  title: 'Pay rent',
  status: 'TODO',
} as Task;
const TASKS_URL = '/api/lists/1/tasks';

// Страница списка (spec 9.1, 9.3): неизвестный список — toast и переход на /,
// удалённый открытый список — переход без toast, до загрузки — ничего;
// задачи грузятся только для списка из store, после изменений страница
// перезагружает задачи и счётчики.
describe('TaskListPage', () => {
  const store = {
    lists: signal<TaskList[]>([]),
    loaded: signal(false),
    refresh: vi.fn<ListsStore['refresh']>(),
  };
  const api = {
    tasksUrl: vi.fn<TasksApi['tasksUrl']>(),
    update: vi.fn<TasksApi['update']>(),
    remove: vi.fn<TasksApi['remove']>(),
  };
  const dialog = { open: vi.fn() };
  const router = {
    navigateByUrl: vi.fn<Router['navigateByUrl']>(),
    navigate: vi.fn<Router['navigate']>(),
  };
  const snackBar = { open: vi.fn<MatSnackBar['open']>() };
  let http: HttpTestingController;

  // listId не задан — режим «All tasks» (data.mode = 'all'); query —
  // query-параметры адреса; withTemplate — настоящий шаблон со всеми
  // дочерними компонентами.
  function setup(
    listId?: string,
    query: Record<string, unknown> = {},
    withTemplate = false,
  ): ComponentFixture<TaskListPage> {
    TestBed.configureTestingModule({
      imports: [TaskListPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ListsStore, useValue: store },
        { provide: TasksApi, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: {} },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    if (!withTemplate) {
      TestBed.overrideComponent(TaskListPage, {
        set: { template: '', imports: [] },
      });
    }
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(TaskListPage);
    if (listId === undefined) {
      fixture.componentRef.setInput('mode', 'all');
    } else {
      fixture.componentRef.setInput('listId', listId);
    }
    for (const [name, value] of Object.entries(query)) {
      fixture.componentRef.setInput(name, value);
    }
    TestBed.tick();

    return fixture;
  }

  async function setupWithTasks(tasks: Task[] = [TASK]): Promise<TaskListPage> {
    store.lists.set([WORK]);
    store.loaded.set(true);
    const fixture = setup('1');
    http.expectOne(TASKS_URL).flush(tasks);
    await fixture.whenStable();

    return fixture.componentInstance;
  }

  function closeDialogWith(value: unknown): void {
    dialog.open.mockReturnValue({ afterClosed: () => of(value) });
  }

  beforeEach(() => {
    store.lists.set([]);
    store.loaded.set(false);
    store.refresh.mockReset();
    store.refresh.mockResolvedValue();
    api.tasksUrl.mockReset();
    api.tasksUrl.mockImplementation((id) =>
      id === undefined ? '/api/tasks' : `/api/lists/${id}/tasks`,
    );
    api.update.mockReset();
    api.remove.mockReset();
    dialog.open.mockReset();
    router.navigateByUrl.mockReset();
    router.navigateByUrl.mockResolvedValue(true);
    router.navigate.mockReset();
    router.navigate.mockResolvedValue(true);
    snackBar.open.mockReset();
  });

  afterEach(() => http.verify());

  it('does nothing before the lists are loaded', () => {
    setup('1');

    expect(snackBar.open).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('finds the list by the route id without leaving the page', async () => {
    const page = await setupWithTasks();

    expect(page.list()).toEqual(WORK);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('shows a toast and goes to / when the list is not found', () => {
    store.lists.set([WORK]);
    store.loaded.set(true);

    setup('99');
    http.expectNone(() => true);

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      'List not found',
      'Close',
      { duration: 5000 },
    );
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/');
  });

  // Как ParseIdPipe на сервере: другие записи id — несуществующий список,
  // а не список 1; адрес запроса задач из такого id не строится.
  it.each(['01', '0x1', '1e0', ' 1', '1.0', '../sample-data'])(
    'treats the route id "%s" as a missing list without requests',
    (listId) => {
      store.lists.set([WORK]);
      store.loaded.set(true);

      setup(listId);
      http.expectNone(() => true);

      expect(api.tasksUrl).not.toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
        'List not found',
        'Close',
        { duration: 5000 },
      );
      expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/');
    },
  );

  it('goes to / without a toast when the shown list is deleted', async () => {
    await setupWithTasks();

    store.lists.set([]);
    TestBed.tick();

    expect(snackBar.open).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/');
  });

  it('loads the tasks of the list from the store', async () => {
    const page = await setupWithTasks();

    expect(page.tasks.value()).toEqual([TASK]);
  });

  it('does not request tasks until the list is in the store', () => {
    setup('1');

    http.expectNone(TASKS_URL);
  });

  it('refreshes the lists when the tasks request returns 404', async () => {
    store.lists.set([WORK]);
    store.loaded.set(true);
    const fixture = setup('1');

    http.expectOne(TASKS_URL).flush(null, { status: 404, statusText: 'x' });
    await fixture.whenStable();
    TestBed.tick();

    expect(store.refresh).toHaveBeenCalledOnce();
  });

  it('reloads tasks and lists after a task is created', async () => {
    const page = await setupWithTasks();
    closeDialogWith(TASK);

    await page.createTask();
    TestBed.tick();

    http.expectOne(TASKS_URL).flush([TASK, { ...TASK, id: 8 }]);
    expect(store.refresh).toHaveBeenCalledOnce();
  });

  it('reloads nothing when the task dialog is dismissed', async () => {
    const page = await setupWithTasks();
    closeDialogWith(undefined);

    await page.editTask(TASK);
    TestBed.tick();

    http.expectNone(TASKS_URL);
    expect(store.refresh).not.toHaveBeenCalled();
  });

  it('sends the new status and reloads', async () => {
    const page = await setupWithTasks();
    api.update.mockResolvedValue(TASK);

    await page.changeStatus(TASK, 'DONE');
    TestBed.tick();

    expect(api.update).toHaveBeenCalledExactlyOnceWith(7, { status: 'DONE' });
    http.expectOne(TASKS_URL).flush([TASK]);
    expect(store.refresh).toHaveBeenCalledOnce();
  });

  it('reloads even when the status update fails', async () => {
    const page = await setupWithTasks();
    api.update.mockRejectedValue(new Error('failed'));

    await page.changeStatus(TASK, 'DONE');
    TestBed.tick();

    http.expectOne(TASKS_URL).flush([TASK]);
    expect(store.refresh).toHaveBeenCalledOnce();
  });

  it('deletes a task after the user confirms and reloads', async () => {
    const page = await setupWithTasks();
    closeDialogWith(true);
    api.remove.mockResolvedValue();

    await page.deleteTask(TASK);
    TestBed.tick();

    expect(dialog.open).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ title: 'Delete "Pay rent"?' }),
      }),
    );
    expect(api.remove).toHaveBeenCalledExactlyOnceWith(7);
    http.expectOne(TASKS_URL).flush([]);
    expect(store.refresh).toHaveBeenCalledOnce();
  });

  it('keeps the task when the user cancels the confirmation', async () => {
    const page = await setupWithTasks();
    closeDialogWith(false);

    await page.deleteTask(TASK);
    TestBed.tick();

    expect(api.remove).not.toHaveBeenCalled();
    http.expectNone(TASKS_URL);
  });

  it('reloads after a failed delete', async () => {
    const page = await setupWithTasks();
    closeDialogWith(true);
    api.remove.mockRejectedValue(new Error('failed'));

    await page.deleteTask(TASK);
    TestBed.tick();

    http.expectOne(TASKS_URL).flush([TASK]);
    expect(store.refresh).toHaveBeenCalledOnce();
  });

  // Фильтры (spec 9.4): параметры запроса берутся из query-параметров адреса.
  it('sends the search and filters from the URL as request params', () => {
    store.lists.set([WORK]);
    store.loaded.set(true);

    setup('1', { q: ' milk ', status: 'TODO' });

    http.expectOne(`${TASKS_URL}?search=milk&status=TODO`);
  });

  it('does not send invalid URL values', () => {
    store.lists.set([WORK]);
    store.loaded.set(true);

    setup('1', { status: 'FOO', priority: ['LOW', 'HIGH'], due: 'all' });

    http.expectOne(TASKS_URL);
  });

  it('requests tasks again when a query input changes', async () => {
    store.lists.set([WORK]);
    store.loaded.set(true);
    const fixture = setup('1');
    http.expectOne(TASKS_URL).flush([TASK]);
    await fixture.whenStable();

    fixture.componentRef.setInput('priority', 'HIGH');
    TestBed.tick();

    http.expectOne(`${TASKS_URL}?priority=HIGH`);
  });

  it('keeps the previous tasks while the new filter result loads', async () => {
    store.lists.set([WORK]);
    store.loaded.set(true);
    const fixture = setup('1');
    http.expectOne(TASKS_URL).flush([TASK]);
    await fixture.whenStable();
    // Шаблон читает visibleTasks при каждом показе; без шаблона — вручную.
    expect(fixture.componentInstance.visibleTasks()).toEqual([TASK]);

    fixture.componentRef.setInput('q', 'rent');
    TestBed.tick();
    const request = http.expectOne(`${TASKS_URL}?search=rent`);
    expect(fixture.componentInstance.visibleTasks()).toEqual([TASK]);

    request.flush([]);
    await fixture.whenStable();
    expect(fixture.componentInstance.visibleTasks()).toEqual([]);
  });

  it('navigates with the new filters in the URL and replaces history', () => {
    const page = setup('1').componentInstance;

    page.changeQuery({ search: 'milk', status: 'DONE', due: 'all' });

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { q: 'milk', status: 'DONE' },
      replaceUrl: true,
    });
  });

  it('resets the filters by navigating with no params', () => {
    const page = setup('1').componentInstance;

    page.resetFilters();

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(
      [],
      expect.objectContaining({ queryParams: {}, replaceUrl: true }),
    );
  });

  // «All tasks» (spec 9.3): страница без listId, задачи всех списков.
  it('loads all tasks at once without waiting for the lists', () => {
    setup();

    http.expectOne('/api/tasks');
    expect(snackBar.open).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  // Роутер кладёт в input и query-параметры: ?listId= на /tasks не должен
  // переключать страницу на список (замечание security-reviewer).
  it('stays in All tasks when the URL has a listId query param', () => {
    store.lists.set([WORK]);
    store.loaded.set(true);

    const page = setup(undefined, { listId: '1' }).componentInstance;

    http.expectOne('/api/tasks');
    expect(page.allTasks()).toBe(true);
    expect(page.list()).toBeUndefined();
    expect(page.title()).toBe('All tasks');
    expect(snackBar.open).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('maps list ids to names only in All tasks', () => {
    store.lists.set([WORK, { ...WORK, id: 2, name: 'Home' }]);

    const all = setup().componentInstance;
    http.expectOne('/api/tasks');
    expect(all.listNames()).toEqual(
      new Map([
        [1, 'Work'],
        [2, 'Home'],
      ]),
    );
  });

  it('has no list names inside a list', async () => {
    const page = await setupWithTasks();

    expect(page.listNames()).toBeNull();
  });

  it('cannot create a task in All tasks without lists', () => {
    const page = setup().componentInstance;
    http.expectOne('/api/tasks');

    expect(page.canCreate()).toBe(false);
  });

  it('opens the dialog without a list when creating in All tasks', async () => {
    store.lists.set([WORK]);
    const page = setup().componentInstance;
    http.expectOne('/api/tasks').flush([]);
    closeDialogWith(undefined);

    await page.createTask();

    expect(dialog.open).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({ data: { listId: undefined } }),
    );
  });

  // Настоящий шаблон: пустые состояния (spec 9.6).
  it('shows No tasks match with Reset filters when filtered', async () => {
    store.lists.set([WORK]);
    store.loaded.set(true);
    const fixture = setup('1', { q: 'zzz' }, true);
    http.expectOne(`${TASKS_URL}?search=zzz`).flush([]);
    await fixture.whenStable();

    const empty: HTMLElement =
      fixture.nativeElement.querySelector('app-empty-state');
    expect(empty.textContent).toContain('No tasks match');
    expect(empty.querySelector('button')?.textContent).toContain(
      'Reset filters',
    );
  });

  it('shows No tasks yet with New task when not filtered', async () => {
    store.lists.set([WORK]);
    store.loaded.set(true);
    const fixture = setup('1', {}, true);
    http.expectOne(TASKS_URL).flush([]);
    await fixture.whenStable();

    const empty: HTMLElement =
      fixture.nativeElement.querySelector('app-empty-state');
    expect(empty.textContent).toContain('No tasks yet');
    expect(empty.querySelector('button')?.textContent).toContain('New task');
  });

  it('asks to create a list first in All tasks without lists', async () => {
    store.loaded.set(true);
    const fixture = setup(undefined, {}, true);
    http.expectOne('/api/tasks').flush([]);
    await fixture.whenStable();

    const empty: HTMLElement =
      fixture.nativeElement.querySelector('app-empty-state');
    expect(empty.textContent).toContain('Create a list first');
    expect(empty.querySelector('button')).toBeNull();
    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    );
    const create = buttons.find((b) => b.textContent?.includes('New task'));
    expect(create?.disabled).toBe(true);
  });
});
