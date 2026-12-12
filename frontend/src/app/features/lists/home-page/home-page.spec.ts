import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import type { TaskList } from '@vk-todo/shared';
import { ListsStore } from '../../../core/lists.store';
import { HomePage } from './home-page';

// Главная страница (spec 9.1): переход на первый список или пустое
// состояние, ничего до загрузки списков.
describe('HomePage', () => {
  const store = {
    lists: signal<TaskList[]>([]),
    loaded: signal(false),
  };
  const router = { navigate: vi.fn<Router['navigate']>() };

  function setup(): HomePage {
    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        { provide: ListsStore, useValue: store },
        { provide: Router, useValue: router },
        { provide: MatDialog, useValue: {} },
      ],
    });
    TestBed.overrideComponent(HomePage, {
      set: { template: '', imports: [] },
    });
    const fixture = TestBed.createComponent(HomePage);
    TestBed.tick();

    return fixture.componentInstance;
  }

  beforeEach(() => {
    store.lists.set([]);
    store.loaded.set(false);
    router.navigate.mockReset();
    router.navigate.mockResolvedValue(true);
  });

  it('opens the first list with replaceUrl once loaded', () => {
    store.lists.set([
      { id: 5, name: 'Work' },
      { id: 6, name: 'Home' },
    ]);
    store.loaded.set(true);

    const page = setup();

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/lists', 5], {
      replaceUrl: true,
    });
    expect(page.isEmpty()).toBe(false);
  });

  it('shows the empty state when loaded with no lists', () => {
    store.loaded.set(true);

    const page = setup();

    expect(page.isEmpty()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('does nothing before the lists are loaded', () => {
    const page = setup();

    expect(page.isEmpty()).toBe(false);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
