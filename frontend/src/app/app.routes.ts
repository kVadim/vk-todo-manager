import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guards';

// Маршруты (spec 9.1). /login — вне оболочки и только без входа. Экраны
// после входа — дочерние маршруты оболочки под authGuard; /tasks
// («All tasks») добавится в F4.
// Экраны грузятся лениво (loadComponent): начальный бандл остаётся в
// пределах бюджета сборки, Material-компоненты оболочки, диалогов и форм
// приходят отдельными частями.
export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login-page/login-page').then((m) => m.LoginPage),
    canActivate: [guestGuard],
  },
  {
    path: '',
    loadComponent: () => import('./layout/shell/shell').then((m) => m.Shell),
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/lists/home-page/home-page').then(
            (m) => m.HomePage,
          ),
      },
      {
        path: 'lists/:listId',
        loadComponent: () =>
          import('./features/tasks/task-list-page/task-list-page').then(
            (m) => m.TaskListPage,
          ),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
