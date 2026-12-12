import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { TaskList } from '@vk-todo/shared';
import { INLINE_VALIDATION_ERRORS } from './http-context';
import { ListsStore } from './lists.store';

const WORK: TaskList = { id: 1, name: 'Work', taskCount: 0, openTaskCount: 0 };
const HOME: TaskList = { id: 2, name: 'Home', taskCount: 0, openTaskCount: 0 };
const SERVER_ERROR = { status: 500, statusText: 'Server Error' };

// Хранилище списков (F2, 4): состояние меняется только после ответа
// сервера, ошибка оставляет его как было, reset игнорирует поздний ответ.
describe('ListsStore', () => {
  let store: ListsStore;
  let http: HttpTestingController;

  async function loadWith(lists: TaskList[]): Promise<void> {
    const done = store.load();
    http.expectOne('/api/lists').flush(lists);
    await done;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(ListsStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sets the lists and loaded flag after a successful load', async () => {
    const done = store.load();
    expect(store.loading()).toBe(true);

    http.expectOne('/api/lists').flush([WORK, HOME]);
    await done;

    expect(store.lists()).toEqual([WORK, HOME]);
    expect(store.loaded()).toBe(true);
    expect(store.loading()).toBe(false);
  });

  it('sets the error flag and keeps loaded false when load fails', async () => {
    const done = store.load();
    http.expectOne('/api/lists').flush(null, SERVER_ERROR);
    await done;

    expect(store.error()).toBe(true);
    expect(store.loaded()).toBe(false);
    expect(store.loading()).toBe(false);
  });

  it('appends the created list after the server answers', async () => {
    await loadWith([WORK]);

    const done = store.create('Home');
    expect(store.lists()).toEqual([WORK]);

    const request = http.expectOne('/api/lists');
    expect(request.request.body).toEqual({ name: 'Home' });
    expect(request.request.context.get(INLINE_VALIDATION_ERRORS)).toBe(true);
    request.flush(HOME);

    await expect(done).resolves.toEqual(HOME);
    expect(store.lists()).toEqual([WORK, HOME]);
  });

  it('keeps the lists and rejects when create fails', async () => {
    await loadWith([WORK]);

    const done = store.create('Home');
    http.expectOne('/api/lists').flush(null, SERVER_ERROR);

    await expect(done).rejects.toBeDefined();
    expect(store.lists()).toEqual([WORK]);
  });

  it('replaces the renamed list after the server answers', async () => {
    await loadWith([WORK, HOME]);
    const renamed: TaskList = {
      id: 1,
      name: 'Job',
      taskCount: 0,
      openTaskCount: 0,
    };

    const done = store.rename(1, 'Job');
    expect(store.lists()).toEqual([WORK, HOME]);

    const request = http.expectOne('/api/lists/1');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ name: 'Job' });
    expect(request.request.context.get(INLINE_VALIDATION_ERRORS)).toBe(true);
    request.flush(renamed);
    await done;

    expect(store.lists()).toEqual([renamed, HOME]);
  });

  it('keeps the lists and rejects when rename fails', async () => {
    await loadWith([WORK, HOME]);

    const done = store.rename(1, 'Job');
    http.expectOne('/api/lists/1').flush(null, SERVER_ERROR);

    await expect(done).rejects.toBeDefined();
    expect(store.lists()).toEqual([WORK, HOME]);
  });

  it('removes the list after the server answers', async () => {
    await loadWith([WORK, HOME]);

    const done = store.remove(1);
    expect(store.lists()).toEqual([WORK, HOME]);

    const request = http.expectOne('/api/lists/1');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await done;

    expect(store.lists()).toEqual([HOME]);
  });

  it('keeps the lists and rejects when remove fails', async () => {
    await loadWith([WORK, HOME]);

    const done = store.remove(1);
    http.expectOne('/api/lists/1').flush(null, SERVER_ERROR);

    await expect(done).rejects.toBeDefined();
    expect(store.lists()).toEqual([WORK, HOME]);
  });

  it('clears the state on reset and ignores a late load response', async () => {
    await loadWith([WORK]);
    const late = store.load();

    store.reset();
    expect(store.lists()).toEqual([]);
    expect(store.loaded()).toBe(false);

    http.expectOne('/api/lists').flush([HOME]);
    await late;

    expect(store.lists()).toEqual([]);
    expect(store.loaded()).toBe(false);
    expect(store.loading()).toBe(false);
  });

  it('ignores a create response that arrives after reset', async () => {
    await loadWith([WORK]);
    const late = store.create('Home');

    store.reset();
    http.expectOne('/api/lists').flush(HOME);
    await late;

    expect(store.lists()).toEqual([]);
  });

  it('refreshes the lists without the loading flag', async () => {
    await loadWith([WORK]);
    const counted: TaskList[] = [{ ...WORK, taskCount: 2, openTaskCount: 1 }];

    const done = store.refresh();
    expect(store.loading()).toBe(false);
    http.expectOne('/api/lists').flush(counted);
    await done;

    expect(store.lists()).toEqual(counted);
  });

  it('keeps the lists when refresh fails', async () => {
    await loadWith([WORK]);

    const done = store.refresh();
    http.expectOne('/api/lists').flush(null, SERVER_ERROR);
    await done;

    expect(store.lists()).toEqual([WORK]);
    expect(store.error()).toBe(false);
  });

  it('ignores a refresh response that arrives after reset', async () => {
    await loadWith([WORK]);
    const late = store.refresh();

    store.reset();
    http.expectOne('/api/lists').flush([HOME]);
    await late;

    expect(store.lists()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });

  it('takes the lists from the sample data response', async () => {
    const done = store.createSampleData();

    const request = http.expectOne('/api/sample-data');
    expect(request.request.method).toBe('POST');
    request.flush([WORK, HOME]);
    await done;

    expect(store.lists()).toEqual([WORK, HOME]);
    expect(store.loaded()).toBe(true);
  });

  it('ignores a sample data response that arrives after reset', async () => {
    const late = store.createSampleData();

    store.reset();
    http.expectOne('/api/sample-data').flush([WORK, HOME]);
    await late;

    expect(store.lists()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });

  it('refreshes the lists when creating sample data fails', async () => {
    const done = store.createSampleData();
    http.expectOne('/api/sample-data').flush(null, SERVER_ERROR);
    await vi.waitFor(() => http.expectOne('/api/lists').flush([WORK]));
    await done;

    expect(store.lists()).toEqual([WORK]);
  });
});
