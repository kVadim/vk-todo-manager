import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guards';
import { LoginPage } from './features/auth/login-page/login-page';
import { Shell } from './layout/shell/shell';

// Маршруты (spec 9.1). /login — вне оболочки и только без входа. Экраны
// после входа — дочерние маршруты оболочки под authGuard: /, /lists/:listId
// и /tasks добавятся в F2–F4.
export const routes: Routes = [
  {
    path: 'login',
    component: LoginPage,
    canActivate: [guestGuard],
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
