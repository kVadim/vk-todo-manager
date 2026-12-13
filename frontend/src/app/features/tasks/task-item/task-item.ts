import { Component, computed, input, output, type Signal } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatChip, MatChipSet } from '@angular/material/chips';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatOption, MatSelect } from '@angular/material/select';
import type { Task, TaskStatus } from '@vk-todo/shared';
import { formatDueDate } from '../../../core/dates';
import { PRIORITY_LABELS, STATUS_OPTIONS } from '../task-options';

@Component({
  imports: [
    MatChip,
    MatChipSet,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatOption,
    MatSelect,
  ],
  selector: 'app-task-item',
  styleUrl: './task-item.scss',
  templateUrl: './task-item.html',
})
export class TaskItem {
  readonly task = input.required<Task>();
  readonly today = input.required<string>();
  readonly listName = input<string | null>(null);

  readonly statusChange = output<TaskStatus>();
  readonly edit = output<void>();
  readonly remove = output<void>();

  readonly statusOptions = STATUS_OPTIONS;

  readonly isDone: Signal<boolean> = computed(
    () => this.task().status === 'DONE',
  );
  readonly isOverdue: Signal<boolean> = computed(() => {
    const dueDate = this.task().dueDate;

    return dueDate !== null && dueDate < this.today() && !this.isDone();
  });
  readonly dueLabel: Signal<string | null> = computed(() => {
    const dueDate = this.task().dueDate;

    return dueDate === null ? null : formatDueDate(dueDate, this.today());
  });
  readonly priorityLabel: Signal<string> = computed(
    () => PRIORITY_LABELS[this.task().priority],
  );
}
