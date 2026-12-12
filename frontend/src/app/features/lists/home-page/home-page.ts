import {
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  type Signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { ListsStore } from '../../../core/lists.store';
import { openListDialog } from '../../../layout/list-dialog/list-dialog';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';

// Маршрут / (spec 9.1): если списки есть — переход на первый, если нет —
// пустое состояние с кнопками Create list и Create sample data (spec 9.6).
@Component({
  imports: [EmptyState, MatButton, MatIcon],
  selector: 'app-home-page',
  templateUrl: './home-page.html',
})
export class HomePage {
  private readonly store = inject(ListsStore);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  // Идёт запрос тестовых данных: кнопка недоступна, второго запроса нет.
  readonly creatingSampleData = signal(false);

  // Только после успешной загрузки: пока списки грузятся, экран пустой,
  // без мелькания «No lists yet».
  readonly isEmpty: Signal<boolean> = computed(
    () => this.store.loaded() && this.store.lists().length === 0,
  );

  constructor() {
    // Списки загружены и не пусты — на первый. replaceUrl: кнопка «Назад»
    // не должна возвращать на / и снова перенаправлять.
    effect(() => {
      const first = this.store.lists()[0];
      if (this.store.loaded() && first) {
        untracked(
          () =>
            void this.router.navigate(['/lists', first.id], {
              replaceUrl: true,
            }),
        );
      }
    });
  }

  // После создания первого списка effect выше сам перейдёт на него.
  async createList(): Promise<void> {
    await openListDialog(this.dialog);
  }

  // Тестовые данные (spec 7.3). После ответа списки в store не пусты, и
  // effect выше перейдёт на первый. Ошибку (например, 409) покажет toast.
  async createSampleData(): Promise<void> {
    this.creatingSampleData.set(true);
    try {
      await this.store.createSampleData();
    } finally {
      this.creatingSampleData.set(false);
    }
  }
}
