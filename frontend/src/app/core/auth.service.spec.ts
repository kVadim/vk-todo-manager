import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { AuthUser } from '@vk-todo/shared';
import { AuthService } from './auth.service';
import { SKIP_ERROR_HANDLING } from './http-context';

const USER: AuthUser = {
  id: 1,
  provider: 'github',
  email: null,
  displayName: 'Test User',
  avatarUrl: null,
};

// Сервис текущего пользователя (spec 6): me, logout и сброс при ошибках.
describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;
  const navigateByUrl = vi.fn<Router['navigateByUrl']>();

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    navigateByUrl.mockReset();
    navigateByUrl.mockResolvedValue(true);
    TestBed.inject(Router).navigateByUrl = navigateByUrl;
  });

  afterEach(() => http.verify());

  it('sets the user when /api/auth/me responds with 200', async () => {
    const done = service.loadMe();
    const request = http.expectOne('/api/auth/me');
    expect(request.request.context.get(SKIP_ERROR_HANDLING)).toBe(true);
    request.flush(USER);
    await done;

    expect(service.user()).toEqual(USER);
    expect(service.isAuthenticated()).toBe(true);
  });

  it('leaves the user empty when /api/auth/me responds with 401', async () => {
    const done = service.loadMe();
    http
      .expectOne('/api/auth/me')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    await done;

    expect(service.user()).toBeNull();
  });

  it('clears the user and goes to /login after logout', async () => {
    const loaded = service.loadMe();
    http.expectOne('/api/auth/me').flush(USER);
    await loaded;

    const done = service.logout();
    const request = http.expectOne('/api/auth/logout');
    expect(request.request.context.get(SKIP_ERROR_HANDLING)).toBe(true);
    request.flush(null);
    await done;

    expect(service.user()).toBeNull();
    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/login');
  });

  it('still clears the user and goes to /login when logout fails', async () => {
    const loaded = service.loadMe();
    http.expectOne('/api/auth/me').flush(USER);
    await loaded;

    const done = service.logout();
    http
      .expectOne('/api/auth/logout')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await done;

    expect(service.user()).toBeNull();
    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/login');
  });
});
