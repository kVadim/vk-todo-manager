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

@Component({
  imports: [EmptyState, MatButton, MatIcon],
  selector: 'app-home-page',
  templateUrl: './home-page.html',
})
export class HomePage {
  private readonly store = inject(ListsStore);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);

  readonly creatingSampleData = signal(false);

  readonly isEmpty: Signal<boolean> = computed(
    () => this.store.loaded() && this.store.lists().length === 0,
  );

  constructor() {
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

  async createList(): Promise<void> {
    await openListDialog(this.dialog);
  }

  async createSampleData(): Promise<void> {
    this.creatingSampleData.set(true);
    try {
      await this.store.createSampleData();
    } finally {
      this.creatingSampleData.set(false);
    }
  }
}
