import { HttpClient, type HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  CreateTaskRequest,
  Task,
  UpdateTaskRequest,
} from '@vk-todo/shared';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class TasksApi {
  private readonly http = inject(HttpClient);

  tasksUrl(listId?: number): string {
    return listId === undefined ? '/api/tasks' : `/api/lists/${listId}/tasks`;
  }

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
