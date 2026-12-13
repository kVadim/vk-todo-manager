import {
  Component,
  computed,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
  type ValidatorFn,
} from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MatDatepicker,
  MatDatepickerInput,
  MatDatepickerToggle,
} from '@angular/material/datepicker';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import {
  MatError,
  MatFormField,
  MatLabel,
  MatSuffix,
} from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import type {
  CreateTaskRequest,
  Task,
  TaskList,
  TaskPriority,
  TaskStatus,
  UpdateTaskRequest,
} from '@vk-todo/shared';
import { firstValueFrom } from 'rxjs';
import { fromIsoDate, toIsoDate } from '../../../core/dates';
import { applyServerErrors, errorText } from '../../../core/form-errors';
import { inlineValidationErrors } from '../../../core/http-context';
import { ListsStore } from '../../../core/lists.store';
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from '../task-options';
import { TasksApi } from '../tasks-api';

const TITLE_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 5000;

export interface TaskDialogData {
  listId?: number;
  task?: Task;
}

const titleValidator: ValidatorFn = (control) => {
  const length = String(control.value).trim().length;

  if (length === 0) {
    return { required: true };
  }

  return length > TITLE_MAX_LENGTH
    ? { maxlength: { requiredLength: TITLE_MAX_LENGTH, actualLength: length } }
    : null;
};

@Component({
  imports: [
    MatButton,
    MatDatepicker,
    MatDatepickerInput,
    MatDatepickerToggle,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatError,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatInput,
    MatLabel,
    MatOption,
    MatSelect,
    MatSuffix,
    ReactiveFormsModule,
  ],
  providers: [provideNativeDateAdapter()],
  selector: 'app-task-dialog',
  styleUrl: './task-dialog.scss',
  templateUrl: './task-dialog.html',
})
export class TaskDialog {
  private readonly data = inject<TaskDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<TaskDialog, Task>>(MatDialogRef);
  private readonly api = inject(TasksApi);
  private readonly store = inject(ListsStore);

  readonly title: string = this.data.task ? 'Edit task' : 'New task';
  readonly chooseList: boolean =
    !this.data.task && this.data.listId === undefined;
  readonly statusOptions = STATUS_OPTIONS;
  readonly priorityOptions = PRIORITY_OPTIONS;

  readonly form = new FormGroup({
    listId: new FormControl<number | null>(
      { value: this.data.listId ?? null, disabled: !this.chooseList },
      { validators: [Validators.required] },
    ),
    title: new FormControl(this.data.task?.title ?? '', {
      nonNullable: true,
      validators: [titleValidator],
    }),
    description: new FormControl(this.data.task?.description ?? '', {
      nonNullable: true,
      validators: [Validators.maxLength(DESCRIPTION_MAX_LENGTH)],
    }),
    status: new FormControl<TaskStatus>(this.data.task?.status ?? 'TODO', {
      nonNullable: true,
    }),
    priority: new FormControl<TaskPriority>(
      this.data.task?.priority ?? 'MEDIUM',
      { nonNullable: true },
    ),
    dueDate: new FormControl<Date | null>(
      this.data.task?.dueDate ? fromIsoDate(this.data.task.dueDate) : null,
    ),
  });
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  readonly lists: Signal<TaskList[]> = this.store.lists;

  readonly listError: Signal<string> = this.errorSignal(
    this.form.controls.listId,
    { required: 'Choose a list' },
  );
  readonly titleError: Signal<string> = this.errorSignal(
    this.form.controls.title,
    {
      required: 'Enter a title',
      maxlength: `Use at most ${TITLE_MAX_LENGTH} characters`,
    },
  );
  readonly descriptionError: Signal<string> = this.errorSignal(
    this.form.controls.description,
    { maxlength: `Use at most ${DESCRIPTION_MAX_LENGTH} characters` },
  );
  readonly dueDateError: Signal<string> = this.errorSignal(
    this.form.controls.dueDate,
    { matDatepickerParse: 'Enter a valid date' },
  );
  private readonly dueDateValue = toSignal(
    this.form.controls.dueDate.valueChanges,
    { initialValue: this.form.controls.dueDate.value },
  );
  readonly hasDueDate: Signal<boolean> = computed(
    () => this.dueDateValue() !== null,
  );

  clearDueDate(): void {
    this.form.controls.dueDate.setValue(null);
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) {
      return;
    }

    const task = this.data.task;
    const changes = task ? this.changesOf(task) : null;
    if (task && changes && Object.keys(changes).length === 0) {
      this.dialogRef.close(task);
      return;
    }

    this.saving.set(true);
    this.formError.set(null);

    try {
      const saved =
        task && changes
          ? await this.api.update(task.id, changes, inlineValidationErrors())
          : await this.createTask();
      this.dialogRef.close(saved);
    } catch (error) {
      this.formError.set(applyServerErrors(this.form, error));
      this.saving.set(false);
    }
  }

  private createTask(): Promise<Task> {
    const listId = this.form.controls.listId.value;
    if (listId === null) {
      return Promise.reject(new Error('No list to create the task in'));
    }

    return this.api.create(listId, this.values(), inlineValidationErrors());
  }

  private values(): CreateTaskRequest {
    const { title, description, status, priority, dueDate } =
      this.form.getRawValue();

    return {
      title: title.trim(),
      description,
      status,
      priority,
      dueDate: dueDate ? toIsoDate(dueDate) : null,
    };
  }

  private changesOf(task: Task): UpdateTaskRequest {
    const values = this.values();
    const changes: UpdateTaskRequest = {};

    if (values.title !== task.title) {
      changes.title = values.title;
    }
    if (values.description !== task.description) {
      changes.description = values.description;
    }
    if (values.status !== task.status) {
      changes.status = values.status;
    }
    if (values.priority !== task.priority) {
      changes.priority = values.priority;
    }
    if (values.dueDate !== task.dueDate) {
      changes.dueDate = values.dueDate;
    }

    return changes;
  }

  private errorSignal(
    control: AbstractControl,
    messages: Record<string, string>,
  ): Signal<string> {
    const events = toSignal(control.events, { initialValue: null });

    return computed(() => {
      events();

      return errorText(control, messages);
    });
  }
}

export function openTaskDialog(
  dialog: MatDialog,
  data: TaskDialogData,
): Promise<Task | undefined> {
  const dialogRef = dialog.open<TaskDialog, TaskDialogData, Task>(TaskDialog, {
    data,
    width: '560px',
  });

  return firstValueFrom(dialogRef.afterClosed());
}
