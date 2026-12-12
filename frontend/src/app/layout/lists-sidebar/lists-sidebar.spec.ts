import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import type { TaskList } from '@vk-todo/shared';
import { of } from 'rxjs';
import { ListsStore } from '../../core/lists.store';
import { ListsSidebar } from './lists-sidebar';

const WORK: TaskList = { id: 1, name: 'Work', taskCount: 0, openTaskCount: 0 };

// Боковая панель списков (spec 9.2, 9.3): переход на созданный список и
// удаление только после подтверждения.
describe('ListsSidebar', () => {
  const store = {
    lists: signal<TaskList[]>([WORK]),
    loading: signal(false),
    error: signal(false),
    load: vi.fn<ListsStore['load']>(),
    remove: vi.fn<ListsStore['remove']>(),
  };
  const dialog = { open: vi.fn() };
  const router = { navigate: vi.fn<Router['navigate']>() };

  function setup(): ListsSidebar {
    TestBed.configureTestingModule({
      imports: [ListsSidebar],
      providers: [
        { provide: ListsStore, useValue: store },
        { provide: MatDialog, useValue: dialog },
        { provide: Router, useValue: router },
      ],
    });
    TestBed.overrideComponent(ListsSidebar, {
      set: { template: '', imports: [] },
    });

    return TestBed.createComponent(ListsSidebar).componentInstance;
  }

  function closeDialogWith(value: unknown): void {
    dialog.open.mockReturnValue({ afterClosed: () => of(value) });
  }

  beforeEach(() => {
    store.remove.mockReset();
    dialog.open.mockReset();
    router.navigate.mockReset();
    router.navigate.mockResolvedValue(true);
  });

  it('opens the created list after the dialog saves it', async () => {
    closeDialogWith(WORK);

    await setup().create();

    expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/lists', 1]);
  });

  it('does not navigate when the create dialog is dismissed', async () => {
    closeDialogWith(undefined);

    await setup().create();

    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('removes the list after the user confirms', async () => {
    closeDialogWith(true);
    store.remove.mockResolvedValue();

    await setup().confirmDelete(WORK);

    expect(store.remove).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('keeps the list when the user cancels the confirmation', async () => {
    closeDialogWith(false);

    await setup().confirmDelete(WORK);

    expect(store.remove).not.toHaveBeenCalled();
  });

  it.each([
    [0, 'Delete "Work"?'],
    [1, 'Delete "Work" and its 1 task?'],
    [12, 'Delete "Work" and its 12 tasks?'],
  ])('asks with %i tasks: %s', async (taskCount, title) => {
    closeDialogWith(false);

    await setup().confirmDelete({ ...WORK, taskCount });

    expect(dialog.open).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ title }),
      }),
    );
  });

  it('swallows a failed remove', async () => {
    closeDialogWith(true);
    store.remove.mockRejectedValue(new Error('failed'));

    await expect(setup().confirmDelete(WORK)).resolves.toBeUndefined();
  });
});
