import { HttpClient } from '@angular/common/http';
import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
  type Signal,
} from '@angular/core';
import { Router } from '@angular/router';
import type { AuthUser } from '@vk-todo/shared';
import { firstValueFrom } from 'rxjs';
import { skipErrorHandling } from './http-context';

export const AUTH_CHANNEL_NAME = 'vk-todo-auth';
export const LOGOUT_MESSAGE = 'logout';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly currentUser = signal<AuthUser | null>(null);
  private readonly channel = new BroadcastChannel(AUTH_CHANNEL_NAME);

  readonly user: Signal<AuthUser | null> = this.currentUser.asReadonly();
  readonly isAuthenticated: Signal<boolean> = computed(
    () => this.user() !== null,
  );

  constructor() {
    this.channel.onmessage = (event: MessageEvent) => {
      if (event.data === LOGOUT_MESSAGE) {
        this.clear();
        void this.router.navigateByUrl('/login');
      }
    };
    inject(DestroyRef).onDestroy(() => this.channel.close());
  }

  async loadMe(): Promise<void> {
    try {
      const user = await firstValueFrom(
        this.http.get<AuthUser>('/api/auth/me', {
          context: skipErrorHandling(),
        }),
      );
      this.currentUser.set(user);
    } catch {
      this.currentUser.set(null);
    }
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post<void>('/api/auth/logout', null, {
          context: skipErrorHandling(),
        }),
      );
    } catch {
      // Sign out locally even if the server call failed.
    }

    this.clear();
    this.channel.postMessage(LOGOUT_MESSAGE);
    await this.router.navigateByUrl('/login');
  }

  clear(): void {
    this.currentUser.set(null);
  }
}
