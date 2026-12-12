import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal, type Signal } from '@angular/core';
import type { ListNameRequest, TaskList } from '@vk-todo/shared';
import { firstValueFrom } from 'rxjs';
import { inlineValidationErrors } from './http-context';

const LISTS_URL = '/api/lists';
const SAMPLE_DATA_URL = '/api/sample-data';

// Единственный источник списков (архитектура 3.2): их читают боковая
// панель, главная страница и страница списка. Состояние меняется только
// после ответа сервера. Ошибки запросов показывает errorInterceptor (toast),
// сюда они приходят, чтобы вызывающий код мог на них отреагировать.
@Injectable({ providedIn: 'root' })
export class ListsStore {
  private readonly http = inject(HttpClient);

  private readonly listsState = signal<TaskList[]>([]);
  private readonly loadingState = signal(false);
  private readonly loadedState = signal(false);
  private readonly errorState = signal(false);

  // Номер «сессии» store: reset() его увеличивает, и ответ запроса,
  // начатого до сброса (например, до выхода), уже не попадёт в состояние.
  private generation = 0;

  readonly lists: Signal<TaskList[]> = this.listsState.asReadonly();
  readonly loading: Signal<boolean> = this.loadingState.asReadonly();
  // Первая загрузка завершилась успешно: отличает «ещё не загружено» от
  // «списков нет» (главная страница показывает пустое состояние только во
  // втором случае).
  readonly loaded: Signal<boolean> = this.loadedState.asReadonly();
  readonly error: Signal<boolean> = this.errorState.asReadonly();

  async load(): Promise<void> {
    const generation = this.generation;
    this.loadingState.set(true);
    this.errorState.set(false);

    try {
      const lists = await firstValueFrom(this.http.get<TaskList[]>(LISTS_URL));
      if (generation === this.generation) {
        this.listsState.set(lists);
        this.loadedState.set(true);
      }
    } catch {
      if (generation === this.generation) {
        this.errorState.set(true);
      }
    } finally {
      if (generation === this.generation) {
        this.loadingState.set(false);
      }
    }
  }

  // Тихая перезагрузка после изменения задач: обновляет счётчики без
  // полосы загрузки в боковой панели. Ошибку покажет interceptor, списки
  // останутся прежними.
  async refresh(): Promise<void> {
    const generation = this.generation;

    try {
      const lists = await firstValueFrom(this.http.get<TaskList[]>(LISTS_URL));
      if (generation === this.generation) {
        this.listsState.set(lists);
        this.loadedState.set(true);
      }
    } catch {
      // Toast уже показан interceptor'ом.
    }
  }

  // Тестовые данные (spec 7.3): ответ — все списки пользователя со
  // счётчиками. 409, если списки уже есть: toast покажет interceptor, а
  // списки перечитываются, чтобы показать актуальные.
  async createSampleData(): Promise<void> {
    const generation = this.generation;

    try {
      const lists = await firstValueFrom(
        this.http.post<TaskList[]>(SAMPLE_DATA_URL, null),
      );
      if (generation === this.generation) {
        this.listsState.set(lists);
        this.loadedState.set(true);
      }
    } catch {
      await this.refresh();
    }
  }

  // Новый список — в конец: порядок как у сервера, по времени создания.
  // create и rename вызывает диалог списка: ошибки 400 он показывает у поля.
  async create(name: string): Promise<TaskList> {
    const generation = this.generation;
    const body: ListNameRequest = { name };
    const list = await firstValueFrom(
      this.http.post<TaskList>(LISTS_URL, body, {
        context: inlineValidationErrors(),
      }),
    );
    this.updateLists(generation, (lists) => [...lists, list]);

    return list;
  }

  async rename(id: number, name: string): Promise<TaskList> {
    const generation = this.generation;
    const body: ListNameRequest = { name };
    const list = await firstValueFrom(
      this.http.patch<TaskList>(`${LISTS_URL}/${id}`, body, {
        context: inlineValidationErrors(),
      }),
    );
    this.updateLists(generation, (lists) =>
      lists.map((item) => (item.id === id ? list : item)),
    );

    return list;
  }

  async remove(id: number): Promise<void> {
    const generation = this.generation;
    await firstValueFrom(this.http.delete<void>(`${LISTS_URL}/${id}`));
    this.updateLists(generation, (lists) =>
      lists.filter((item) => item.id !== id),
    );
  }

  // Вызывает Shell при уничтожении (выход, 401): следующий пользователь не
  // увидит чужих списков даже на мгновение.
  reset(): void {
    this.generation++;
    this.listsState.set([]);
    this.loadingState.set(false);
    this.loadedState.set(false);
    this.errorState.set(false);
  }

  // Меняет списки, только если с начала запроса не было reset(): ответ,
  // пришедший после выхода, не должен попасть к следующему пользователю.
  private updateLists(
    generation: number,
    change: (lists: TaskList[]) => TaskList[],
  ): void {
    if (generation === this.generation) {
      this.listsState.update(change);
    }
  }
}
