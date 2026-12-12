import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ListsStore } from '../../core/lists.store';
import { Shell } from './shell';

// Оболочка (spec 9.2): загружает списки при создании, а при уничтожении
// (выход, 401) очищает их и закрывает открытые диалоги, чтобы данные
// пользователя не остались на странице входа.
describe('Shell', () => {
  const store = {
    load: vi.fn<ListsStore['load']>(),
    reset: vi.fn<ListsStore['reset']>(),
  };
  const dialog = { closeAll: vi.fn<MatDialog['closeAll']>() };

  beforeEach(() => {
    store.load.mockReset();
    store.load.mockResolvedValue();
    store.reset.mockReset();
    dialog.closeAll.mockReset();

    TestBed.configureTestingModule({
      imports: [Shell],
      providers: [
        { provide: ListsStore, useValue: store },
        { provide: MatDialog, useValue: dialog },
      ],
    });
    TestBed.overrideComponent(Shell, {
      set: { template: '', imports: [] },
    });
  });

  it('loads the lists when created', () => {
    TestBed.createComponent(Shell);

    expect(store.load).toHaveBeenCalledOnce();
    expect(store.reset).not.toHaveBeenCalled();
  });

  it('resets the lists and closes dialogs when destroyed', () => {
    const fixture = TestBed.createComponent(Shell);

    fixture.destroy();

    expect(store.reset).toHaveBeenCalledOnce();
    expect(dialog.closeAll).toHaveBeenCalledOnce();
  });
});
