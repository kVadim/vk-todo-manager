import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guards';

// Маршруты (spec 9.1). /login — вне оболочки и только без входа. Экраны
// после входа — дочерние маршруты оболочки под authGuard. /lists/:listId и
// /tasks («All tasks») — одна страница, режим задаёт data.mode. Не по
// наличию listId: на /tasks роутер положил бы в input и query-параметр
// ?listId=, а data он применяет последней, её query не перекроет.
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
