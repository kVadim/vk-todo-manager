import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

// Корневой компонент — только router-outlet. Шапка и боковая панель — в
// layout/shell, чтобы страница входа (F1) открывалась без них.
@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {}
