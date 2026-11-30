import { Routes } from '@angular/router';
import { Shell } from './layout/shell/shell';

// Экраны после входа открываются внутри оболочки. Дочерние маршруты
// (/, /lists/:listId, /tasks) добавятся в F2–F4, /login вне оболочки — в F1.
export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [],
  },
];
