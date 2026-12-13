import {
  Component,
  computed,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import type { AuthUser } from '@vk-todo/shared';
import { AuthService } from '../../core/auth.service';

@Component({
  imports: [MatButton, MatIcon, MatMenu, MatMenuItem, MatMenuTrigger],
  selector: 'app-user-menu',
  styleUrl: './user-menu.scss',
  templateUrl: './user-menu.html',
})
export class UserMenu {
  private readonly auth = inject(AuthService);

  readonly avatarFailed = signal(false);

  readonly user: Signal<AuthUser | null> = this.auth.user;
  readonly avatarUrl: Signal<string | null> = computed(() =>
    this.avatarFailed() ? null : (this.user()?.avatarUrl ?? null),
  );

  onAvatarError(): void {
    this.avatarFailed.set(true);
  }

  logout(): void {
    void this.auth.logout();
  }
}
