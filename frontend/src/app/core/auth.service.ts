import { HttpClient } from '@angular/common/http';
import {
  computed,
  inject,
  Injectable,
  signal,
  type Signal,
} from '@angular/core';
import { Router } from '@angular/router';
import type { AuthUser } from '@vk-todo/shared';
import { firstValueFrom } from 'rxjs';
import { skipErrorHandling } from './http-context';

// Текущий пользователь (spec 6). Сессия — HttpOnly-cookie, JavaScript её
// не видит, поэтому о входе фронтенд узнаёт только из GET /api/auth/me.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly currentUser = signal<AuthUser | null>(null);

  readonly user: Signal<AuthUser | null> = this.currentUser.asReadonly();
  readonly isAuthenticated: Signal<boolean> = computed(
    () => this.user() !== null,
  );

  // Вызывается из provideAppInitializer до первой навигации: так вход
  // сохраняется после обновления страницы. 401 и любая другая ошибка —
  // пользователь не вошёл, guard'ы отправят его на /login.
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

  // Выход (spec 6): удалить cookie на сервере и перейти на /login.
  // WebSocket закрывает Shell, когда уничтожается при переходе.
  async logout(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post<void>('/api/auth/logout', null, {
          context: skipErrorHandling(),
        }),
      );
    } catch {
      // Сессия уже недействительна или сервер недоступен — всё равно
      // выходим на клиенте.
    }

    this.clear();
    await this.router.navigateByUrl('/login');
  }

  // Забыть пользователя без запроса к серверу: interceptor вызывает при 401.
  clear(): void {
    this.currentUser.set(null);
  }
}
