import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import type { TaskList } from '@vk-todo/shared';
import { ListsStore } from '../../../core/lists.store';
import { TaskListPage } from './task-list-page';

const WORK: TaskList = { id: 1, name: 'Work' };

// Страница списка (spec 9.1): неизвестный список — toast и переход на /,
// удалённый открытый список — переход без toast, до загрузки — ничего.
describe('TaskListPage', () => {
  const store = {
    lists: signal<TaskList[]>([]),
    loaded: signal(false),
  };
  const router = { navigateByUrl: vi.fn<Router['navigateByUrl']>() };
  const snackBar = { open: vi.fn<MatSnackBar['open']>() };

  function setup(listId: string): ComponentFixture<TaskListPage> {
    TestBed.configureTestingModule({
      imports: [TaskListPage],
      providers: [
        { provide: ListsStore, useValue: store },
        { provide: Router, useValue: router },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    TestBed.overrideComponent(TaskListPage, {
      set: { template: '', imports: [] },
    });
    const fixture = TestBed.createComponent(TaskListPage);
    fixture.componentRef.setInput('listId', listId);
    TestBed.tick();

    return fixture;
  }

  beforeEach(() => {
    store.lists.set([]);
    store.loaded.set(false);
    router.navigateByUrl.mockReset();
    router.navigateByUrl.mockResolvedValue(true);
    snackBar.open.mockReset();
  });

  it('does nothing before the lists are loaded', () => {
    setup('1');

    expect(snackBar.open).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('finds the list by the route id without leaving the page', () => {
    store.lists.set([WORK]);
    store.loaded.set(true);

    const page = setup('1').componentInstance;

    expect(page.list()).toEqual(WORK);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('shows a toast and goes to / when the list is not found', () => {
    store.lists.set([WORK]);
    store.loaded.set(true);

    setup('99');

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      'List not found',
      'Close',
      { duration: 5000 },
    );
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/');
  });

  it('goes to / without a toast when the shown list is deleted', () => {
    store.lists.set([WORK]);
    store.loaded.set(true);
    setup('1');

    store.lists.set([]);
    TestBed.tick();

    expect(snackBar.open).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/');
  });
});
