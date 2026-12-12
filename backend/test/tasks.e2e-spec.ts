import type { INestApplication } from '@nestjs/common';
import type { Task, TaskList } from '@vk-todo/shared';
import request from 'supertest';
import { ListsService } from '../src/lists/lists.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './helpers/app.js';
import { createSession } from './helpers/session.js';

const UNAUTHORIZED = {
  statusCode: 401,
  error: 'UNAUTHORIZED',
  message: 'Authentication required',
};

const LIST_NOT_FOUND = {
  statusCode: 404,
  error: 'NOT_FOUND',
  message: 'List not found',
};

const TASK_NOT_FOUND = {
  statusCode: 404,
  error: 'NOT_FOUND',
  message: 'Task not found',
};

// Задачи (F3): создание, чтение, изменение, удаление, валидация, порядок,
// счётчики списков, каскад, searchText и доступ только владельцу
// (spec 5, 7.3, 7.4, 10.1, 10.2).
describe('Tasks (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const api = (): ReturnType<typeof request> => request(app.getHttpServer());

  const createList = async (
    cookie: string,
    name = 'List',
  ): Promise<TaskList> => {
    const response = await api()
      .post('/api/lists')
      .set('Cookie', cookie)
      .send({ name });
    expect(response.status).toBe(201);

    return response.body as TaskList;
  };

  const createTask = async (
    cookie: string,
    listId: number,
    body: Record<string, unknown>,
  ): Promise<Task> => {
    const response = await api()
      .post(`/api/lists/${listId}/tasks`)
      .set('Cookie', cookie)
      .send(body);
    expect(response.status).toBe(201);

    return response.body as Task;
  };

  const getTasks = async (cookie: string, listId: number): Promise<Task[]> => {
    const response = await api()
      .get(`/api/lists/${listId}/tasks`)
      .set('Cookie', cookie);
    expect(response.status).toBe(200);

    return response.body as Task[];
  };

  const getLists = async (cookie: string): Promise<TaskList[]> => {
    const response = await api().get('/api/lists').set('Cookie', cookie);
    expect(response.status).toBe(200);

    return response.body as TaskList[];
  };

  const searchTextOf = async (id: number): Promise<string | undefined> => {
    const row = await app.get(PrismaService).task.findUnique({ where: { id } });

    return row?.searchText;
  };

  // Обязательный тест spec 10.1: пользователь создаёт список и задачу.
  describe('create and read', () => {
    it('creates a list and a task, and the task appears in GET with defaults', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie, 'Work');

      const response = await api()
        .post(`/api/lists/${list.id}/tasks`)
        .set('Cookie', cookie)
        .send({ title: '  Write report  ' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.any(Number) as number,
        listId: list.id,
        title: 'Write report',
        description: '',
        status: 'TODO',
        priority: 'MEDIUM',
        dueDate: null,
        createdAt: expect.any(String) as string,
        updatedAt: expect.any(String) as string,
      });
      // В ответе нет служебных полей.
      expect(response.body).not.toHaveProperty('userId');
      expect(response.body).not.toHaveProperty('searchText');
      expect(await getTasks(cookie, list.id)).toEqual([response.body]);
    });

    it('creates a task with all fields set', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);

      const task = await createTask(cookie, list.id, {
        title: 'Full',
        description: '  keep spaces  ',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: '2026-07-01',
      });

      // Описание хранится как есть, без trim.
      expect(task).toMatchObject({
        title: 'Full',
        description: '  keep spaces  ',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: '2026-07-01',
      });
    });

    it('treats dueDate null in POST as no date', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);

      const task = await createTask(cookie, list.id, {
        title: 'No date',
        dueDate: null,
      });

      expect(task.dueDate).toBeNull();
    });

    it('returns an empty array for a list without tasks', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);

      expect(await getTasks(cookie, list.id)).toEqual([]);
    });

    it('accepts a title of 200 and a description of 5000 characters', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);

      const task = await createTask(cookie, list.id, {
        title: 'a'.repeat(200),
        description: 'd'.repeat(5000),
      });

      expect(task.title).toHaveLength(200);
      expect(task.description).toHaveLength(5000);
    });

    // Длина считается по String.length, как в форме: эмодзи — 2 единицы.
    it('accepts a title of 100 emoji, which is 200 UTF-16 units', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);

      const task = await createTask(cookie, list.id, {
        title: '😀'.repeat(100),
      });

      expect(task.title).toBe('😀'.repeat(100));
    });

    // L4: userId задачи — владелец списка, а не значение из запроса.
    it('stores the list owner as the userId of the task', async () => {
      const { user, cookie } = await createSession(app);
      const list = await createList(cookie);

      const task = await createTask(cookie, list.id, { title: 'Mine' });

      const row = await app
        .get(PrismaService)
        .task.findUnique({ where: { id: task.id } });
      expect(row?.userId).toBe(user.id);
    });
  });

  describe('update and delete', () => {
    it('changes several fields at once and keeps the rest', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const task = await createTask(cookie, list.id, {
        title: 'Old',
        description: 'Keep me',
        dueDate: '2026-07-01',
      });

      const response = await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send({ title: '  New  ', status: 'DONE', priority: 'LOW' });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: task.id,
        listId: list.id,
        title: 'New',
        description: 'Keep me',
        status: 'DONE',
        priority: 'LOW',
        dueDate: '2026-07-01',
      });
      expect(await getTasks(cookie, list.id)).toEqual([response.body]);
    });

    it('sets and clears dueDate with null', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const task = await createTask(cookie, list.id, { title: 'Dated' });

      const set = await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send({ dueDate: '2026-08-09' });
      expect(set.body.dueDate).toBe('2026-08-09');

      const cleared = await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send({ dueDate: null });

      expect(cleared.status).toBe(200);
      expect(cleared.body.dueDate).toBeNull();
      expect((await getTasks(cookie, list.id))[0].dueDate).toBeNull();
    });

    it('deletes a task with 204 and then returns 404 for it', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const task = await createTask(cookie, list.id, { title: 'Temp' });

      const first = await api()
        .delete(`/api/tasks/${task.id}`)
        .set('Cookie', cookie);
      expect(first.status).toBe(204);
      expect(await getTasks(cookie, list.id)).toEqual([]);

      const second = await api()
        .delete(`/api/tasks/${task.id}`)
        .set('Cookie', cookie);
      expect(second.status).toBe(404);
      expect(second.body).toEqual(TASK_NOT_FOUND);

      const patch = await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send({ title: 'x' });
      expect(patch.status).toBe(404);
      expect(patch.body).toEqual(TASK_NOT_FOUND);
    });

    it('returns 404 for a missing list and a missing task', async () => {
      const { cookie } = await createSession(app);

      const get = await api()
        .get('/api/lists/2147483647/tasks')
        .set('Cookie', cookie);
      const post = await api()
        .post('/api/lists/2147483647/tasks')
        .set('Cookie', cookie)
        .send({ title: 'x' });
      const patch = await api()
        .patch('/api/tasks/2147483647')
        .set('Cookie', cookie)
        .send({ title: 'x' });

      expect(get.status).toBe(404);
      expect(get.body).toEqual(LIST_NOT_FOUND);
      expect(post.status).toBe(404);
      expect(post.body).toEqual(LIST_NOT_FOUND);
      expect(patch.status).toBe(404);
      expect(patch.body).toEqual(TASK_NOT_FOUND);
    });
  });

  describe('validation', () => {
    const detailsFor = (
      body: Record<string, unknown>,
    ): Array<{ field: string; message: string }> =>
      body.details as Array<{ field: string; message: string }>;

    it.each<[string, Record<string, unknown>, string]>([
      ['a missing title', {}, 'title'],
      ['an empty title', { title: '' }, 'title'],
      ['a whitespace-only title', { title: '   ' }, 'title'],
      ['a 201-character title', { title: 'a'.repeat(201) }, 'title'],
      ['a non-string title', { title: 5 }, 'title'],
      ['a null title', { title: null }, 'title'],
      [
        'a 5001-character description',
        { title: 'x', description: 'd'.repeat(5001) },
        'description',
      ],
      [
        'a non-string description',
        { title: 'x', description: 5 },
        'description',
      ],
      ['a null description', { title: 'x', description: null }, 'description'],
      ['an unknown status', { title: 'x', status: 'OPEN' }, 'status'],
      ['a null status', { title: 'x', status: null }, 'status'],
      ['a lowercase status', { title: 'x', status: 'todo' }, 'status'],
      ['an unknown priority', { title: 'x', priority: 'URGENT' }, 'priority'],
      ['a null priority', { title: 'x', priority: null }, 'priority'],
      ['a non-existent date', { title: 'x', dueDate: '2026-02-30' }, 'dueDate'],
      ['month 13', { title: 'x', dueDate: '2026-13-01' }, 'dueDate'],
      ['a D/M/YYYY date', { title: 'x', dueDate: '1/12/2026' }, 'dueDate'],
      [
        'a date without zero padding',
        { title: 'x', dueDate: '2026-1-1' },
        'dueDate',
      ],
      ['a numeric date', { title: 'x', dueDate: 20260101 }, 'dueDate'],
      ['an extra listId', { title: 'x', listId: 1 }, 'listId'],
      ['an extra userId', { title: 'x', userId: 1 }, 'userId'],
      ['an extra id', { title: 'x', id: 1 }, 'id'],
      ['an extra searchText', { title: 'x', searchText: 'x' }, 'searchText'],
      [
        'an extra createdAt',
        { title: 'x', createdAt: '2026-01-01T00:00:00.000Z' },
        'createdAt',
      ],
      ['an array title', { title: ['x'] }, 'title'],
      [
        'an array description',
        { title: 'x', description: ['d'] },
        'description',
      ],
      ['an array status', { title: 'x', status: ['TODO'] }, 'status'],
      ['an object priority', { title: 'x', priority: {} }, 'priority'],
      ['an object dueDate', { title: 'x', dueDate: {} }, 'dueDate'],
      ['a title of 101 emoji', { title: '😀'.repeat(101) }, 'title'],
      [
        'a description of 2501 emoji',
        { title: 'x', description: '😀'.repeat(2501) },
        'description',
      ],
    ])('rejects POST with %s', async (_label, body, field) => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);

      const response = await api()
        .post(`/api/lists/${list.id}/tasks`)
        .set('Cookie', cookie)
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
        message: 'Validation failed',
      });
      expect(detailsFor(response.body).map((d) => d.field)).toContain(field);
      expect(await getTasks(cookie, list.id)).toEqual([]);
    });

    it.each<[string, Record<string, unknown>, string]>([
      ['an empty title', { title: '' }, 'title'],
      ['a whitespace-only title', { title: '  ' }, 'title'],
      ['a 201-character title', { title: 'a'.repeat(201) }, 'title'],
      ['a null title', { title: null }, 'title'],
      [
        'a 5001-character description',
        { description: 'd'.repeat(5001) },
        'description',
      ],
      ['a null description', { description: null }, 'description'],
      ['an unknown status', { status: 'OPEN' }, 'status'],
      ['a null status', { status: null }, 'status'],
      ['an unknown priority', { priority: 'URGENT' }, 'priority'],
      ['a null priority', { priority: null }, 'priority'],
      ['a non-existent date', { dueDate: '2026-02-30' }, 'dueDate'],
      ['month 13', { dueDate: '2026-13-01' }, 'dueDate'],
      ['a D/M/YYYY date', { dueDate: '1/12/2026' }, 'dueDate'],
      ['a date without zero padding', { dueDate: '2026-1-1' }, 'dueDate'],
      ['an extra listId', { listId: 1 }, 'listId'],
      ['an extra userId', { userId: 1 }, 'userId'],
      ['an extra id', { id: 1 }, 'id'],
      ['an extra searchText', { searchText: 'x' }, 'searchText'],
      [
        'an extra updatedAt',
        { updatedAt: '2026-01-01T00:00:00.000Z' },
        'updatedAt',
      ],
      ['an array title', { title: ['x'] }, 'title'],
      ['an object priority', { priority: {} }, 'priority'],
      ['an array dueDate', { dueDate: ['2026-12-20'] }, 'dueDate'],
      ['a title of 101 emoji', { title: '😀'.repeat(101) }, 'title'],
    ])('rejects PATCH with %s and keeps the task', async (_l, body, field) => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const task = await createTask(cookie, list.id, { title: 'Keep' });

      const response = await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
        message: 'Validation failed',
      });
      expect(detailsFor(response.body).map((d) => d.field)).toContain(field);
      expect(await getTasks(cookie, list.id)).toEqual([task]);
    });

    it.each(['abc', '0', '-1', '1.5', '2147483648', '1e3', '007'])(
      'rejects malformed id "%s" with 400',
      async (id) => {
        const { cookie } = await createSession(app);
        const list = await createList(cookie);

        const get = await api()
          .get(`/api/lists/${id}/tasks`)
          .set('Cookie', cookie);
        const post = await api()
          .post(`/api/lists/${id}/tasks`)
          .set('Cookie', cookie)
          .send({ title: 'x' });
        const patch = await api()
          .patch(`/api/tasks/${id}`)
          .set('Cookie', cookie)
          .send({ title: 'x' });
        const del = await api()
          .delete(`/api/tasks/${id}`)
          .set('Cookie', cookie);

        for (const response of [get, post, patch, del]) {
          expect(response.status).toBe(400);
          expect(response.body.error).toBe('VALIDATION_ERROR');
        }
        expect(await getTasks(cookie, list.id)).toEqual([]);
      },
    );

    // Раньше class-transformer переполнял стек на таком теле — 500.
    it('rejects a deeply nested body with 400', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const depth = 40_000;
      const body = `{"title":${'['.repeat(depth)}${']'.repeat(depth)}}`;

      const response = await api()
        .post(`/api/lists/${list.id}/tasks`)
        .set('Cookie', cookie)
        .set('Content-Type', 'application/json')
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
        message: 'Request is nested too deeply',
      });
      expect(await getTasks(cookie, list.id)).toEqual([]);
    });
  });

  describe('authentication', () => {
    it.each([
      ['GET /api/lists/1/tasks', 'get', '/api/lists/1/tasks'],
      ['POST /api/lists/1/tasks', 'post', '/api/lists/1/tasks'],
      ['PATCH /api/tasks/1', 'patch', '/api/tasks/1'],
      ['DELETE /api/tasks/1', 'delete', '/api/tasks/1'],
    ] as const)('returns 401 without a session for %s', async (_l, m, url) => {
      const response = await api()[m](url).send({ title: 'x' });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });
  });

  // Доступ к чужим данным (spec 10.1): пользователь B получает 404, а не
  // 403, и задача A не меняется.
  describe('access to another user data', () => {
    it("gives B 404 on A's list and task and leaves them unchanged", async () => {
      const a = await createSession(app);
      const b = await createSession(app);
      const listA = await createList(a.cookie, 'A list');
      const listB = await createList(b.cookie, 'B list');
      const taskA = await createTask(a.cookie, listA.id, { title: 'A task' });
      const taskB = await createTask(b.cookie, listB.id, { title: 'B task' });

      const get = await api()
        .get(`/api/lists/${listA.id}/tasks`)
        .set('Cookie', b.cookie);
      const post = await api()
        .post(`/api/lists/${listA.id}/tasks`)
        .set('Cookie', b.cookie)
        .send({ title: 'Injected' });
      const patch = await api()
        .patch(`/api/tasks/${taskA.id}`)
        .set('Cookie', b.cookie)
        .send({ title: 'Hacked', status: 'DONE' });
      const del = await api()
        .delete(`/api/tasks/${taskA.id}`)
        .set('Cookie', b.cookie);

      expect(get.status).toBe(404);
      expect(get.body).toEqual(LIST_NOT_FOUND);
      expect(post.status).toBe(404);
      expect(post.body).toEqual(LIST_NOT_FOUND);
      expect(patch.status).toBe(404);
      expect(patch.body).toEqual(TASK_NOT_FOUND);
      expect(del.status).toBe(404);
      expect(del.body).toEqual(TASK_NOT_FOUND);

      // Задача A не изменилась, в список A ничего не добавилось.
      expect(await getTasks(a.cookie, listA.id)).toEqual([taskA]);
      // Выдача B содержит только его данные.
      expect(await getTasks(b.cookie, listB.id)).toEqual([taskB]);
      const listsOfB = await getLists(b.cookie);
      expect(listsOfB.map((l) => l.id)).toEqual([listB.id]);
    });

    it('does not let B move A task or use A list id in the body', async () => {
      const a = await createSession(app);
      const b = await createSession(app);
      const listA = await createList(a.cookie);
      const listB = await createList(b.cookie);
      const taskB = await createTask(b.cookie, listB.id, { title: 'Mine' });

      const response = await api()
        .patch(`/api/tasks/${taskB.id}`)
        .set('Cookie', b.cookie)
        .send({ listId: listA.id });

      expect(response.status).toBe(400);
      expect(await getTasks(a.cookie, listA.id)).toEqual([]);
      expect(await getTasks(b.cookie, listB.id)).toEqual([taskB]);
    });
  });

  // Проверка Origin (spec 7.1): изменяющие запросы с чужого адреса — 403
  // даже с действующей cookie, задачи не меняются.
  describe('cross-origin requests', () => {
    it('rejects POST, PATCH and DELETE from another origin', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const task = await createTask(cookie, list.id, { title: 'Mine' });
      const foreign = 'http://localhost:5173';

      const create = await api()
        .post(`/api/lists/${list.id}/tasks`)
        .set('Cookie', cookie)
        .set('Origin', foreign)
        .send({ title: 'Forged' });
      const update = await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .set('Origin', foreign)
        .send({ status: 'DONE' });
      const remove = await api()
        .delete(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .set('Origin', foreign);

      for (const response of [create, update, remove]) {
        expect(response.status).toBe(403);
        expect(response.body.error).toBe('FORBIDDEN');
      }
      expect(await getTasks(cookie, list.id)).toEqual([task]);
    });
  });

  // Список удалили в другой вкладке, пока шёл запрос на создание задачи.
  describe('concurrent list deletion', () => {
    it('returns 404 when the list is deleted after the owner check', async () => {
      const { user, cookie } = await createSession(app);
      const list = await createList(cookie);
      const lists = app.get(ListsService);
      const checked = await lists.findOwned(user.id, list.id);
      const del = await api()
        .delete(`/api/lists/${list.id}`)
        .set('Cookie', cookie);
      expect(del.status).toBe(204);
      // Проверка владельца «успела» пройти до удаления.
      const spy = vi.spyOn(lists, 'findOwned').mockResolvedValueOnce(checked);

      const response = await api()
        .post(`/api/lists/${list.id}/tasks`)
        .set('Cookie', cookie)
        .send({ title: 'Late' });
      spy.mockRestore();

      expect(response.status).toBe(404);
      expect(response.body).toEqual(LIST_NOT_FOUND);
      expect(
        await app.get(PrismaService).task.count({ where: { listId: list.id } }),
      ).toBe(0);
    });
  });

  // Порядок spec 7.4: не DONE, срок по возрастанию (без срока в конце),
  // приоритет HIGH > MEDIUM > LOW, затем создание и id.
  describe('sorting', () => {
    it('returns tasks in the spec order for a mixed set', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const make = (
        title: string,
        extra: Record<string, unknown>,
      ): Promise<Task> => createTask(cookie, list.id, { title, ...extra });

      // Создаются нарочно в «неправильном» порядке.
      await make('done-early', { status: 'DONE', dueDate: '2026-01-01' });
      await make('undated-low', { priority: 'LOW' });
      await make('late-high', { dueDate: '2026-05-01', priority: 'HIGH' });
      await make('early-low', { dueDate: '2026-04-01', priority: 'LOW' });
      await make('undated-high', { priority: 'HIGH' });
      await make('early-high', { dueDate: '2026-04-01', priority: 'HIGH' });
      await make('early-medium-1', { dueDate: '2026-04-01' });
      await make('early-medium-2', { dueDate: '2026-04-01' });
      await make('done-late', { status: 'DONE', priority: 'HIGH' });

      const titles = (await getTasks(cookie, list.id)).map((t) => t.title);

      expect(titles).toEqual([
        'early-high',
        'early-medium-1',
        'early-medium-2',
        'early-low',
        'late-high',
        'undated-high',
        'undated-low',
        'done-early',
        'done-late',
      ]);
    });

    it('moves a task to the end after it is marked DONE', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const first = await createTask(cookie, list.id, {
        title: 'first',
        dueDate: '2026-04-01',
      });
      await createTask(cookie, list.id, {
        title: 'second',
        dueDate: '2026-04-02',
      });

      await api()
        .patch(`/api/tasks/${first.id}`)
        .set('Cookie', cookie)
        .send({ status: 'DONE' });

      const titles = (await getTasks(cookie, list.id)).map((t) => t.title);
      expect(titles).toEqual(['second', 'first']);
    });
  });

  describe('list counts', () => {
    it('shows taskCount and openTaskCount in GET /api/lists', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie, 'Counted');
      const empty = await createList(cookie, 'Empty');
      await createTask(cookie, list.id, { title: 'a' });
      await createTask(cookie, list.id, { title: 'b', status: 'IN_PROGRESS' });
      await createTask(cookie, list.id, { title: 'c', status: 'DONE' });

      const lists = await getLists(cookie);

      expect(lists).toEqual([
        { id: list.id, name: 'Counted', taskCount: 3, openTaskCount: 2 },
        { id: empty.id, name: 'Empty', taskCount: 0, openTaskCount: 0 },
      ]);
    });

    it('updates the counts after a status change and a delete', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const a = await createTask(cookie, list.id, { title: 'a' });
      const b = await createTask(cookie, list.id, { title: 'b' });

      await api()
        .patch(`/api/tasks/${a.id}`)
        .set('Cookie', cookie)
        .send({ status: 'DONE' });
      expect((await getLists(cookie))[0]).toMatchObject({
        taskCount: 2,
        openTaskCount: 1,
      });

      await api().delete(`/api/tasks/${b.id}`).set('Cookie', cookie);
      expect((await getLists(cookie))[0]).toMatchObject({
        taskCount: 1,
        openTaskCount: 0,
      });
    });

    it('includes counts in the PATCH /api/lists/:id response', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie, 'Before');
      await createTask(cookie, list.id, { title: 'a' });
      await createTask(cookie, list.id, { title: 'b', status: 'DONE' });

      const response = await api()
        .patch(`/api/lists/${list.id}`)
        .set('Cookie', cookie)
        .send({ name: 'After' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: list.id,
        name: 'After',
        taskCount: 2,
        openTaskCount: 1,
      });
    });

    it('does not count tasks of another user', async () => {
      const a = await createSession(app);
      const b = await createSession(app);
      const listA = await createList(a.cookie);
      const listB = await createList(b.cookie);
      await createTask(a.cookie, listA.id, { title: 'a' });

      expect(await getLists(b.cookie)).toEqual([
        { id: listB.id, name: 'List', taskCount: 0, openTaskCount: 0 },
      ]);
    });
  });

  describe('cascade', () => {
    it('deletes the tasks of a deleted list', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const keep = await createList(cookie, 'Keep');
      const task = await createTask(cookie, list.id, { title: 'Doomed' });
      const kept = await createTask(cookie, keep.id, { title: 'Survivor' });

      const del = await api()
        .delete(`/api/lists/${list.id}`)
        .set('Cookie', cookie);
      expect(del.status).toBe(204);

      const patch = await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send({ title: 'Still here?' });
      expect(patch.status).toBe(404);
      expect(patch.body).toEqual(TASK_NOT_FOUND);
      expect(await searchTextOf(task.id)).toBeUndefined();
      expect(await getTasks(cookie, keep.id)).toEqual([kept]);
    });
  });

  // searchText не попадает в ответы, поэтому читаем его из базы напрямую.
  describe('searchText', () => {
    it('fills searchText on create', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);

      const task = await createTask(cookie, list.id, {
        title: 'Buy MILK',
        description: 'Two LITRES',
      });

      expect(await searchTextOf(task.id)).toBe('buy milk\ntwo litres');
    });

    it('lowercases Cyrillic text', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);

      const task = await createTask(cookie, list.id, {
        title: 'Привет МИР',
        description: 'Описание',
      });

      const text = await searchTextOf(task.id);
      expect(text?.startsWith('привет мир')).toBe(true);
      expect(text).toBe('привет мир\nописание');
    });

    it('recomputes searchText when only the title changes', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const task = await createTask(cookie, list.id, {
        title: 'Old',
        description: 'Keep DESC',
      });

      await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send({ title: 'НОВОЕ имя' });

      // Описание берётся из текущей задачи.
      expect(await searchTextOf(task.id)).toBe('новое имя\nkeep desc');
    });

    it('recomputes searchText when only the description changes', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const task = await createTask(cookie, list.id, {
        title: 'Keep TITLE',
        description: 'old',
      });

      await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send({ description: 'Новое ОПИСАНИЕ' });

      expect(await searchTextOf(task.id)).toBe('keep title\nновое описание');
    });

    it('keeps searchText consistent when other fields change', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie);
      const task = await createTask(cookie, list.id, {
        title: 'Same',
        description: 'Text',
      });

      await api()
        .patch(`/api/tasks/${task.id}`)
        .set('Cookie', cookie)
        .send({ status: 'DONE', dueDate: '2026-09-09' });

      expect(await searchTextOf(task.id)).toBe('same\ntext');
    });
  });
});
