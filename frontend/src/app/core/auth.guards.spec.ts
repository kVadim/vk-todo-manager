import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
} from '@angular/router';
import { authGuard, guestGuard } from './auth.guards';
import { AuthService } from './auth.service';

// Guard'ы (spec 9.1): authGuard пускает только вошедшего, guestGuard —
// только гостя. AuthService подменён сигналом.
describe('auth guards', () => {
  function run(
    guard: typeof authGuard,
    signedIn: boolean,
  ): ReturnType<typeof authGuard> {
    const user = signal(signedIn ? 1 : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { isAuthenticated: computed(() => user() !== null) },
        },
      ],
    });

    return TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it('authGuard lets a signed-in user in', () => {
    expect(run(authGuard, true)).toBe(true);
  });

  it('authGuard redirects a signed-out user to /login', () => {
    const result = run(authGuard, false);

    expect(result).toEqual(TestBed.inject(Router).createUrlTree(['/login']));
  });

  it('guestGuard lets a signed-out user in', () => {
    expect(run(guestGuard, false)).toBe(true);
  });

  it('guestGuard redirects a signed-in user to /', () => {
    const result = run(guestGuard, true);

    expect(result).toEqual(TestBed.inject(Router).createUrlTree(['/']));
  });
});
