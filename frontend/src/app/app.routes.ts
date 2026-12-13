import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guards';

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
        data: { mode: 'list' },
      },
      {
        path: 'tasks',
        loadComponent: () =>
          import('./features/tasks/task-list-page/task-list-page').then(
            (m) => m.TaskListPage,
          ),
        data: { mode: 'all' },
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
