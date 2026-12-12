import { Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

// Пустое состояние (spec 9.6): иконка, заголовок, пояснение и кнопки
// действий, переданные через ng-content.
@Component({
  imports: [MatIcon],
  selector: 'app-empty-state',
  styleUrl: './empty-state.scss',
  templateUrl: './empty-state.html',
})
export class EmptyState {
  readonly icon = input.required<string>();
  readonly title = input.required<string>();
  readonly message = input<string>();
  // Уровень заголовка по месту: на странице без своего h1 заголовок
  // пустого состояния и есть главный.
  readonly headingLevel = input<1 | 2>(2);
}
