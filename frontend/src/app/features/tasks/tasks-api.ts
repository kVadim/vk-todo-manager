import { HttpClient, type HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  CreateTaskRequest,
  Task,
  UpdateTaskRequest,
} from '@vk-todo/shared';
import { firstValueFrom } from 'rxjs';

// Запросы к задачам (spec 7.3). Список задач страница загружает сама через
// httpResource по tasksUrl(); здесь — изменения. Адреса строятся только из
// числовых id (архитектура 3.2), никогда из сырого параметра маршрута.
@Injectable({ providedIn: 'root' })
export class TasksApi {
  private readonly http = inject(HttpClient);

  // Без listId — задачи всех списков («All tasks», spec 7.3).
  tasksUrl(listId?: number): string {
    return listId === undefined ? '/api/tasks' : `/api/lists/${listId}/tasks`;
  }

  // context — например, inlineValidationErrors() из диалога, который сам
  // показывает ошибки 400 у полей.
  create(
    listId: number,
    body: CreateTaskRequest,
    context?: HttpContext,
  ): Promise<Task> {
    return firstValueFrom(
      this.http.post<Task>(this.tasksUrl(listId), body, { context }),
    );
  }

  update(
    id: number,
    body: UpdateTaskRequest,
    context?: HttpContext,
  ): Promise<Task> {
    return firstValueFrom(
      this.http.patch<Task>(`/api/tasks/${id}`, body, { context }),
    );
  }

  remove(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/api/tasks/${id}`));
  }
}
