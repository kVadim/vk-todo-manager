import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  output,
  type Signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MatFormField,
  MatLabel,
  MatPrefix,
} from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import type {
  DueFilter,
  TaskPriority,
  TaskQuery,
  TaskStatus,
} from '@vk-todo/shared';
import { DUE_OPTIONS, PRIORITY_OPTIONS, STATUS_OPTIONS } from '../task-options';
import { hasFilters, SEARCH_MAX_LENGTH } from '../task-query';

export const SEARCH_DELAY_MS = 300;

const ALL = 'all';

@Component({
  imports: [
    MatButton,
    MatFormField,
    MatIcon,
    MatInput,
    MatLabel,
    MatOption,
    MatPrefix,
    MatSelect,
  ],
  selector: 'app-task-filters',
  styleUrl: './task-filters.scss',
  templateUrl: './task-filters.html',
})
export class TaskFilters {
  readonly query = input.required<TaskQuery>();
  readonly queryChange = output<TaskQuery>();

  private readonly destroyRef = inject(DestroyRef);

  readonly all = ALL;
  readonly statusOptions = STATUS_OPTIONS;
  readonly priorityOptions = PRIORITY_OPTIONS;
  readonly dueOptions = DUE_OPTIONS;
  readonly searchMaxLength = SEARCH_MAX_LENGTH;

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly searchText = linkedSignal<string, string>({
    source: () => this.query().search ?? '',
    computation: (search, previous) =>
      previous !== undefined && previous.value.trim() === search
        ? previous.value
        : search,
  });

  readonly hasFilters: Signal<boolean> = computed(() =>
    hasFilters(this.query()),
  );

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  onSearchInput(value: string): void {
    this.searchText.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.emit({}), SEARCH_DELAY_MS);
  }

  changeStatus(value: TaskStatus | typeof ALL): void {
    this.emit({ status: value === ALL ? undefined : value });
  }

  changePriority(value: TaskPriority | typeof ALL): void {
    this.emit({ priority: value === ALL ? undefined : value });
  }

  changeDue(value: DueFilter): void {
    this.emit({ due: value === ALL ? undefined : value });
  }

  reset(): void {
    clearTimeout(this.searchTimer);
    this.searchText.set('');
    this.queryChange.emit({});
  }

  private emit(changes: TaskQuery): void {
    clearTimeout(this.searchTimer);
    const search = this.searchText().trim();

    this.queryChange.emit({
      ...this.query(),
      search: search || undefined,
      ...changes,
    });
  }
}
