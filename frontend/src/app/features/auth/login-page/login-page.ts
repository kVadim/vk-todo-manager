import { Component, computed, input, type Signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';

// Страница входа (spec 6, 9.1): две кнопки провайдеров и сообщение об
// ошибке, если бэкенд вернул сюда с ?error=oauth_failed.
@Component({
  imports: [MatButton, MatCard, MatCardContent, MatIcon],
  selector: 'app-login-page',
  styleUrl: './login-page.scss',
  templateUrl: './login-page.html',
})
export class LoginPage {
  // Query-параметр error: роутер передаёт его во input
  // (withComponentInputBinding в app.config.ts).
  readonly error = input<string>();

  readonly hasOAuthError: Signal<boolean> = computed(
    () => this.error() === 'oauth_failed',
  );
}
