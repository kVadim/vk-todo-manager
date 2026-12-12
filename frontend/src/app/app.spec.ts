import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { AuthUser } from '@vk-todo/shared';
import { App } from './app';
import { routes } from './app.routes';
import { AuthService } from './core/auth.service';

const USER: AuthUser = {
  id: 1,
  provider: 'github',
  email: null,
  displayName: 'Test User',
  avatarUrl: null,
};

// Настоящие маршруты с guard'ами (spec 9.1): после входа главная страница
// открывается в оболочке с шапкой, боковой панелью и основной областью
// (spec 9.2), без входа — переход на страницу входа. AuthService подменён:
// пользователь задаётся напрямую, без запроса /api/auth/me. Оболочка
// загружает списки — HTTP подменён тестовым бэкендом, запрос в сеть не уходит.
describe('App', () => {
  function setup(user: AuthUser | null): void {
    const currentUser = signal(user);

    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            user: currentUser,
            isAuthenticated: computed(() => currentUser() !== null),
          },
        },
      ],
    });
  }

  it('renders the shell with header, navigation and main area for a signed-in user', async () => {
    setup(USER);
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('header')).not.toBeNull();
    expect(element.querySelector('nav')).not.toBeNull();
    expect(element.querySelector('main')).not.toBeNull();
    expect(element.querySelector('header')?.textContent).toContain('Test User');
  });

  it('redirects a signed-out user to the login page', async () => {
    setup(null);
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    expect(router.url).toBe('/login');
    expect(element.querySelector('header')).toBeNull();
    expect(element.textContent).toContain('Continue with Google');
  });
});
