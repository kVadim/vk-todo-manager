import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { MAT_SNACK_BAR_DEFAULT_OPTIONS } from '@angular/material/snack-bar';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './core/auth.service';
import { errorInterceptor } from './core/error.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Параметры маршрута и query-параметры приходят в компоненты через
    // input(), например ?error=oauth_failed на странице входа.
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([errorInterceptor])),
    // До первой навигации узнаём, вошёл ли пользователь: guard'ам нужен
    // готовый ответ, а вход сохраняется после обновления страницы (spec 6).
    provideAppInitializer(() => inject(AuthService).loadMe()),
    // Все toast — вверху по центру (spec 9.6): там их видно сразу, и они не
    // закрывают кнопки внизу диалогов. Длительность задаёт каждый вызов.
    {
      provide: MAT_SNACK_BAR_DEFAULT_OPTIONS,
      useValue: { verticalPosition: 'top' },
    },
  ],
};
