import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

// Экраны после входа (spec 9.1): без входа — переход на /login.
export const authGuard: CanActivateFn = () => {
  const isAuthenticated = inject(AuthService).isAuthenticated();

  return isAuthenticated ? true : inject(Router).createUrlTree(['/login']);
};

// Страница входа: если пользователь уже вошёл — переход на /.
export const guestGuard: CanActivateFn = () => {
  const isAuthenticated = inject(AuthService).isAuthenticated();

  return isAuthenticated ? inject(Router).createUrlTree(['/']) : true;
};
