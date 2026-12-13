import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = () => {
  const isAuthenticated = inject(AuthService).isAuthenticated();

  return isAuthenticated ? true : inject(Router).createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = () => {
  const isAuthenticated = inject(AuthService).isAuthenticated();

  return isAuthenticated ? inject(Router).createUrlTree(['/']) : true;
};
