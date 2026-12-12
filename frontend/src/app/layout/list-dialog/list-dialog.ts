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
  type ValidatorFn,
} from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import type { TaskList } from '@vk-todo/shared';
import { firstValueFrom } from 'rxjs';
import { applyServerErrors, errorText } from '../../core/form-errors';
import { ListsStore } from '../../core/lists.store';

// Название списка — от 1 до 100 символов после обрезки пробелов (spec 5).
const NAME_MAX_LENGTH = 100;

export interface ListDialogData {
  // Есть — переименование этого списка, нет — создание нового.
  list?: TaskList;
}

// Обязательное поле с пределом длины — после обрезки пробелов, как на
// сервере: «   » — пустое имя.
const listNameValidator: ValidatorFn = (control) => {
  const length = String(control.value).trim().length;

  if (length === 0) {
    return { required: true };
  }

  return length > NAME_MAX_LENGTH
    ? { maxlength: { requiredLength: NAME_MAX_LENGTH, actualLength: length } }
    : null;
};

// Диалог New list и Rename (spec 9.2). Сам сохраняет через ListsStore и
// закрывается с сохранённым списком; при ошибке остаётся открытым (toast
// показывает interceptor).
@Component({
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatError,
    MatFormField,
    MatInput,
    MatLabel,
    ReactiveFormsModule,
  ],
  selector: 'app-list-dialog',
  styleUrl: './list-dialog.scss',
  templateUrl: './list-dialog.html',
})
export class ListDialog {
  private readonly data = inject<ListDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<ListDialog, TaskList>>(MatDialogRef);
  private readonly store = inject(ListsStore);

  readonly title: string = this.data.list ? 'Rename list' : 'New list';

  readonly form = new FormGroup({
    name: new FormControl(this.data.list?.name ?? '', {
      nonNullable: true,
      validators: [listNameValidator],
    }),
  });
  readonly saving = signal(false);
  // Ошибка сервера без поля в форме — над кнопками.
  readonly formError = signal<string | null>(null);

  // Приложение без Zone.js: события поля как сигнал, чтобы текст ошибки
  // пересчитывался. Именно events: они приходят и при вводе, и при
  // setErrors с ошибкой сервера, а каждое событие — новый объект. Сигнал
  // значения или статуса не изменился бы, когда одна ошибка сменяет другую
  // при том же статусе INVALID. Показывать ли ошибку, решает MatFormField:
  // после ухода с поля или попытки сохранить.
  private readonly nameEvents = toSignal(this.form.controls.name.events, {
    initialValue: null,
  });
  readonly nameError: Signal<string> = computed(() => {
    this.nameEvents();

    return errorText(this.form.controls.name, {
      required: 'Enter a name',
      maxlength: `Use at most ${NAME_MAX_LENGTH} characters`,
    });
  });

  // Сохраняет и закрывает диалог. Пока запрос идёт, Save недоступна.
  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    const name = this.form.controls.name.value.trim();

    try {
      const list = this.data.list
        ? await this.store.rename(this.data.list.id, name)
        : await this.store.create(name);
      this.dialogRef.close(list);
    } catch (error) {
      // 400 — у поля (toast для него interceptor не показывает), остальное —
      // toast от interceptor'а; диалог остаётся открытым.
      this.formError.set(applyServerErrors(this.form, error));
      this.saving.set(false);
    }
  }
}

// Открывает диалог: без списка — создание, со списком — переименование.
// Возвращает сохранённый список или undefined, если диалог закрыли.
export function openListDialog(
  dialog: MatDialog,
  list?: TaskList,
): Promise<TaskList | undefined> {
  const dialogRef = dialog.open<ListDialog, ListDialogData, TaskList>(
    ListDialog,
    { data: { list }, width: '400px' },
  );

  return firstValueFrom(dialogRef.afterClosed());
}
