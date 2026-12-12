import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { TaskList } from '@vk-todo/shared';
import { ListsStore } from '../../core/lists.store';
import { ListDialog, type ListDialogData } from './list-dialog';

const WORK: TaskList = { id: 1, name: 'Work', taskCount: 0, openTaskCount: 0 };

// Диалог New list / Rename (spec 9.2): проверка названия после обрезки
// пробелов, сохранение через store и поведение при ошибке.
describe('ListDialog', () => {
  const store = {
    create: vi.fn<ListsStore['create']>(),
    rename: vi.fn<ListsStore['rename']>(),
  };
  const dialogRef = { close: vi.fn<MatDialogRef<ListDialog>['close']>() };

  function setup(data: ListDialogData = {}): ListDialog {
    TestBed.configureTestingModule({
      imports: [ListDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: ListsStore, useValue: store },
      ],
    });
    TestBed.overrideComponent(ListDialog, {
      set: { template: '', imports: [] },
    });

    return TestBed.createComponent(ListDialog).componentInstance;
  }

  beforeEach(() => {
    store.create.mockReset();
    store.rename.mockReset();
    dialogRef.close.mockReset();
  });

  it('rejects a blank name', () => {
    const dialog = setup();

    dialog.form.controls.name.setValue('   ');

    expect(dialog.nameError()).toBe('Enter a name');
  });

  it('counts the length after trimming and rejects over 100', () => {
    const dialog = setup();
    const name = dialog.form.controls.name;

    name.setValue(`  ${'a'.repeat(100)}  `);
    expect(name.valid).toBe(true);

    name.setValue('a'.repeat(101));
    expect(dialog.nameError()).toBe('Use at most 100 characters');
  });

  it('updates the message when one error replaces another', () => {
    // Статус поля остаётся INVALID, а текст ошибки должен смениться.
    const dialog = setup();
    const name = dialog.form.controls.name;

    name.setValue('   ');
    expect(dialog.nameError()).toBe('Enter a name');

    name.setValue('a'.repeat(101));
    expect(dialog.nameError()).toBe('Use at most 100 characters');
  });

  it('does not save while the name is invalid', async () => {
    const dialog = setup();
    dialog.form.controls.name.setValue('  ');

    await dialog.save();

    expect(store.create).not.toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('creates a list with the trimmed name and closes with it', async () => {
    store.create.mockResolvedValue(WORK);
    const dialog = setup();
    dialog.form.controls.name.setValue('  Work  ');

    await dialog.save();

    expect(store.create).toHaveBeenCalledExactlyOnceWith('Work');
    expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(WORK);
  });

  it('renames the given list and closes with the result', async () => {
    const renamed: TaskList = {
      id: 1,
      name: 'Job',
      taskCount: 0,
      openTaskCount: 0,
    };
    store.rename.mockResolvedValue(renamed);
    const dialog = setup({ list: WORK });
    expect(dialog.form.controls.name.value).toBe('Work');

    dialog.form.controls.name.setValue(' Job ');
    await dialog.save();

    expect(store.rename).toHaveBeenCalledExactlyOnceWith(1, 'Job');
    expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(renamed);
  });

  it('stays open and stops saving when the request fails', async () => {
    store.create.mockRejectedValue(new Error('failed'));
    const dialog = setup();
    dialog.form.controls.name.setValue('Work');

    const done = dialog.save();
    expect(dialog.saving()).toBe(true);
    await done;

    expect(dialog.saving()).toBe(false);
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('puts server 400 details on the name or above the buttons', async () => {
    store.create.mockRejectedValue(
      new HttpErrorResponse({
        status: 400,
        error: {
          statusCode: 400,
          error: 'Bad Request',
          message: 'Validation failed',
          details: [
            { field: 'name', message: 'name is taken' },
            { field: 'other', message: 'other is wrong' },
          ],
        },
      }),
    );
    const dialog = setup();
    dialog.form.controls.name.setValue('Work');

    await dialog.save();

    expect(dialog.nameError()).toBe('name is taken');
    expect(dialog.formError()).toBe('other is wrong');
    expect(dialog.saving()).toBe(false);
  });
});
