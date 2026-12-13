import { Component, computed, input, type Signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';

@Component({
  imports: [MatButton, MatCard, MatCardContent, MatIcon],
  selector: 'app-login-page',
  styleUrl: './login-page.scss',
  templateUrl: './login-page.html',
})
export class LoginPage {
  readonly error = input<string>();

  readonly hasOAuthError: Signal<boolean> = computed(
    () => this.error() === 'oauth_failed',
  );
}
