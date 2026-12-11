import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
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
  ],
};
