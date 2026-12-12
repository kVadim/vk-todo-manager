import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

export interface ConfirmDialogData {
  title: string;
  message: string;
  // Текст кнопки подтверждения, например Delete.
  confirmLabel: string;
}

// Подтверждение опасного действия (spec 9.3): в Material готового диалога
// нет. Возвращает true только при нажатии кнопки подтверждения.
@Component({
  imports: [
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
  ],
  selector: 'app-confirm-dialog',
  styleUrl: './confirm-dialog.scss',
  templateUrl: './confirm-dialog.html',
})
export class ConfirmDialog {
  readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}

// Открывает диалог и ждёт ответа. Закрытие по Escape или клику мимо —
// тоже «нет».
export async function openConfirmDialog(
  dialog: MatDialog,
  data: ConfirmDialogData,
): Promise<boolean> {
  const dialogRef = dialog.open<ConfirmDialog, ConfirmDialogData, boolean>(
    ConfirmDialog,
    { data, width: '400px' },
  );
  const result = await firstValueFrom(dialogRef.afterClosed());

  return result === true;
}
