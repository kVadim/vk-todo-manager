import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { Task, TaskList } from '@vk-todo/shared';
import { INLINE_VALIDATION_ERRORS } from '../../../core/http-context';
import { ListsStore } from '../../../core/lists.store';
import { TasksApi } from '../tasks-api';
import { TaskDialog, type TaskDialogData } from './task-dialog';

const TASK = {
  id: 7,
  listId: 3,
  title: 'Pay rent',
  description: 'Before Friday',
  status: 'TODO',
  priority: 'MEDIUM',
  dueDate: '2026-12-14',
} as Task;

function validationError(
  details: { field: string; message: string }[],
): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 400,
    error: {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation failed',
      details,
    },
  });
}

// Диалог New task и Edit task (spec 9.3, обязательный тест формы 10.3):
// проверка полей, запрос из значений формы, только изменённые поля при
// редактировании и ошибки сервера у полей.
describe('TaskDialog', () => {
  const api = {
    create: vi.fn<TasksApi['create']>(),
    update: vi.fn<TasksApi['update']>(),
  };
  const dialogRef = { close: vi.fn<MatDialogRef<TaskDialog>['close']>() };
  const store = { lists: signal<TaskList[]>([]) };

  function setup(data: TaskDialogData = { listId: 3 }): TaskDialog {
    TestBed.configureTestingModule({
      imports: [TaskDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: TasksApi, useValue: api },
        { provide: ListsStore, useValue: store },
      ],
    });
    TestBed.overrideComponent(TaskDialog, {
      set: { template: '', imports: [] },
    });

    return TestBed.createComponent(TaskDialog).componentInstance;
  }

  beforeEach(() => {
    api.create.mockReset();
    api.update.mockReset();
    dialogRef.close.mockReset();
  });

  it('rejects a blank title', () => {
    const dialog = setup();

    dialog.form.controls.title.setValue('   ');

    expect(dialog.titleError()).toBe('Enter a title');
  });

  it('counts the title length after trimming and rejects over 200', () => {
    const dialog = setup();
    const title = dialog.form.controls.title;

    title.setValue(`  ${'a'.repeat(200)}  `);
    expect(title.valid).toBe(true);

    title.setValue('a'.repeat(201));
    expect(dialog.titleError()).toBe('Use at most 200 characters');
  });

  it('rejects a description over 5000 characters', () => {
    const dialog = setup();
    const description = dialog.form.controls.description;

    description.setValue('a'.repeat(5000));
    expect(dialog.descriptionError()).toBe('');

    description.setValue('a'.repeat(5001));
    expect(dialog.descriptionError()).toBe('Use at most 5000 characters');
  });

  it('rejects an unparsable due date', () => {
    const dialog = setup();

    dialog.form.controls.dueDate.setErrors({ matDatepickerParse: true });

    expect(dialog.dueDateError()).toBe('Enter a valid date');
  });

  it('does not save while the form is invalid', async () => {
    const dialog = setup();
    dialog.form.controls.title.setValue('  ');

    await dialog.save();

    expect(api.create).not.toHaveBeenCalled();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('creates a task with the trimmed title and a local date', async () => {
    api.create.mockResolvedValue(TASK);
    const dialog = setup();
    dialog.form.patchValue({
      title: '  Pay rent  ',
      description: 'Before Friday',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      // Конец суток: через toISOString() в поясе UTC- дата ушла бы вперёд.
      dueDate: new Date(2026, 11, 14, 23, 30),
    });

    await dialog.save();

    expect(api.create).toHaveBeenCalledExactlyOnceWith(
      3,
      {
        title: 'Pay rent',
        description: 'Before Friday',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: '2026-12-14',
      },
      expect.any(Object),
    );
    expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(TASK);
  });

  it('creates a task without a due date as null', async () => {
    api.create.mockResolvedValue(TASK);
    const dialog = setup();
    dialog.form.controls.title.setValue('Pay rent');

    await dialog.save();

    expect(api.create).toHaveBeenCalledExactlyOnceWith(
      3,
      expect.objectContaining({ title: 'Pay rent', dueDate: null }),
      expect.any(Object),
    );
  });

  it('marks the create request to show validation errors itself', async () => {
    api.create.mockResolvedValue(TASK);
    const dialog = setup();
    dialog.form.controls.title.setValue('Pay rent');

    await dialog.save();

    const context = api.create.mock.lastCall?.[2];
    expect(context?.get(INLINE_VALIDATION_ERRORS)).toBe(true);
  });

  it('sends only the changed fields when editing', async () => {
    const updated = { ...TASK, title: 'Pay the rent' } as Task;
    api.update.mockResolvedValue(updated);
    const dialog = setup({ listId: 3, task: TASK });
    expect(dialog.form.controls.title.value).toBe('Pay rent');

    dialog.form.controls.title.setValue('Pay the rent');
    await dialog.save();

    expect(api.update).toHaveBeenCalledExactlyOnceWith(
      7,
      { title: 'Pay the rent' },
      expect.any(Object),
    );
    expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(updated);
  });

  it('sends a cleared due date as null when editing', async () => {
    api.update.mockResolvedValue(TASK);
    const dialog = setup({ listId: 3, task: TASK });

    dialog.clearDueDate();
    await dialog.save();

    expect(api.update).toHaveBeenCalledExactlyOnceWith(
      7,
      { dueDate: null },
      expect.any(Object),
    );
  });

  it('closes with the original task when nothing changed', async () => {
    const dialog = setup({ listId: 3, task: TASK });

    await dialog.save();

    expect(api.update).not.toHaveBeenCalled();
    expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(TASK);
  });

  it('puts server details on the fields and the rest in formError', async () => {
    api.create.mockRejectedValue(
      validationError([
        { field: 'title', message: 'title is already used' },
        { field: 'listId', message: 'list is wrong' },
      ]),
    );
    const dialog = setup();
    dialog.form.controls.title.setValue('Pay rent');

    const done = dialog.save();
    expect(dialog.saving()).toBe(true);
    await done;

    expect(dialog.titleError()).toBe('title is already used');
    expect(dialog.formError()).toBe('list is wrong');
    expect(dialog.saving()).toBe(false);
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  // «All tasks» (spec 9.3): список не задан и выбирается в диалоге.
  it('requires a list when creating from All tasks', async () => {
    const dialog = setup({});
    dialog.form.controls.title.setValue('Pay rent');

    await dialog.save();

    expect(dialog.listError()).toBe('Choose a list');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('creates the task in the list chosen from All tasks', async () => {
    api.create.mockResolvedValue(TASK);
    const dialog = setup({});
    dialog.form.patchValue({ listId: 5, title: 'Pay rent' });

    await dialog.save();

    expect(api.create).toHaveBeenCalledExactlyOnceWith(
      5,
      expect.objectContaining({ title: 'Pay rent' }),
      expect.any(Object),
    );
  });

  it('disables the list control when the list is given', () => {
    const dialog = setup({ listId: 3 });
    dialog.form.controls.title.setValue('Pay rent');

    expect(dialog.form.controls.listId.disabled).toBe(true);
    expect(dialog.form.valid).toBe(true);
  });

  it('disables the list control when editing', () => {
    const dialog = setup({ task: TASK });

    expect(dialog.form.controls.listId.disabled).toBe(true);
    expect(dialog.form.valid).toBe(true);
  });

  it('shows a server error of the disabled list field in formError', async () => {
    api.create.mockRejectedValue(
      validationError([{ field: 'listId', message: 'list is wrong' }]),
    );
    const dialog = setup();
    dialog.form.controls.title.setValue('Pay rent');

    await dialog.save();

    expect(dialog.formError()).toBe('list is wrong');
  });

  it('stays open and stops saving when the request fails', async () => {
    api.create.mockRejectedValue(new Error('failed'));
    const dialog = setup();
    dialog.form.controls.title.setValue('Pay rent');

    await dialog.save();

    expect(dialog.saving()).toBe(false);
    expect(dialog.formError()).toBeNull();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });
});
