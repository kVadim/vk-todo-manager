import type { INestApplication } from '@nestjs/common';
import type { TaskList } from '@vk-todo/shared';
import request from 'supertest';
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

// Списки (F2): создание, чтение, переименование, удаление, валидация,
// доступ только владельцу и каскад при удалении пользователя
// (spec 5, 7.3, 10.1).
describe('Lists (e2e)', () => {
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
    name: string,
  ): Promise<TaskList> => {
    const response = await api()
      .post('/api/lists')
      .set('Cookie', cookie)
      .send({ name });
    expect(response.status).toBe(201);

    return response.body as TaskList;
  };

  const getLists = async (cookie: string): Promise<TaskList[]> => {
    const response = await api().get('/api/lists').set('Cookie', cookie);
    expect(response.status).toBe(200);

    return response.body as TaskList[];
  };

  const validationError = (
    field: string,
    message: string,
  ): Record<string, unknown> => ({
    statusCode: 400,
    error: 'VALIDATION_ERROR',
    message: 'Validation failed',
    details: [{ field, message }],
  });

  // Обязательный тест spec 10.1 (часть про список).
  describe('create and read', () => {
    it('creates a list with a trimmed name and returns it in GET', async () => {
      const { cookie } = await createSession(app);

      const response = await api()
        .post('/api/lists')
        .set('Cookie', cookie)
        .send({ name: '  Work  ' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: expect.any(Number) as number,
        name: 'Work',
        taskCount: 0,
        openTaskCount: 0,
      });
      expect(await getLists(cookie)).toEqual([response.body]);
    });

    it('returns several lists in creation order', async () => {
      const { cookie } = await createSession(app);
      const first = await createList(cookie, 'Zebra');
      const second = await createList(cookie, 'Apple');
      const third = await createList(cookie, 'Middle');

      // Порядок по id, а не по алфавиту.
      expect(await getLists(cookie)).toEqual([first, second, third]);
    });
  });

  describe('rename and delete', () => {
    it('renames a list and shows the new name in GET', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie, 'Old');

      const response = await api()
        .patch(`/api/lists/${list.id}`)
        .set('Cookie', cookie)
        .send({ name: '  New  ' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: list.id,
        name: 'New',
        taskCount: 0,
        openTaskCount: 0,
      });
      expect(await getLists(cookie)).toEqual([
        { id: list.id, name: 'New', taskCount: 0, openTaskCount: 0 },
      ]);
    });

    it('deletes a list with 204 and then returns 404 for it', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie, 'Temp');

      const first = await api()
        .delete(`/api/lists/${list.id}`)
        .set('Cookie', cookie);
      expect(first.status).toBe(204);
      expect(await getLists(cookie)).toEqual([]);

      const second = await api()
        .delete(`/api/lists/${list.id}`)
        .set('Cookie', cookie);
      expect(second.status).toBe(404);
      expect(second.body).toEqual(LIST_NOT_FOUND);
    });

    it('returns 404 when renaming a missing list', async () => {
      const { cookie } = await createSession(app);

      const response = await api()
        .patch('/api/lists/2147483647')
        .set('Cookie', cookie)
        .send({ name: 'x' });

      expect(response.status).toBe(404);
      expect(response.body).toEqual(LIST_NOT_FOUND);
    });
  });

  describe('validation', () => {
    it('accepts a name of exactly 100 characters', async () => {
      const { cookie } = await createSession(app);
      const name = 'a'.repeat(100);

      const list = await createList(cookie, name);

      expect(list.name).toBe(name);
    });

    it.each([
      ['an empty name', { name: '' }],
      ['a whitespace-only name', { name: '   ' }],
      ['a 101-character name', { name: 'a'.repeat(101) }],
      ['a missing name', {}],
      ['a non-string name', { name: 123 }],
      ['an extra field', { name: 'ok', color: 'red' }],
    ])('rejects POST with %s', async (_label, body) => {
      const { cookie } = await createSession(app);

      const response = await api()
        .post('/api/lists')
        .set('Cookie', cookie)
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        statusCode: 400,
        error: 'VALIDATION_ERROR',
        message: 'Validation failed',
      });
      expect(response.body.details.length).toBeGreaterThan(0);
      expect(await getLists(cookie)).toEqual([]);
    });

    it('reports the name field for an invalid name', async () => {
      const { cookie } = await createSession(app);

      const response = await api()
        .post('/api/lists')
        .set('Cookie', cookie)
        .send({ name: '   ' });

      expect(response.body.details).toEqual([
        { field: 'name', message: expect.any(String) as string },
      ]);
    });

    it('rejects PATCH with an invalid name and keeps the old one', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie, 'Keep');

      const response = await api()
        .patch(`/api/lists/${list.id}`)
        .set('Cookie', cookie)
        .send({ name: 'a'.repeat(101) });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
      expect(await getLists(cookie)).toEqual([list]);
    });

    // Кроме явно неверных — записи, которые Number() понял бы как число:
    // принимается только десятичная запись без знака и ведущих нулей.
    it.each([
      'abc',
      '0',
      '-1',
      '1.5',
      '99999999999',
      '2147483648',
      '1e3',
      '0x10',
      '+1',
      '%201',
      '1%20',
      '007',
    ])('rejects id "%s" for PATCH and DELETE with 400', async (id) => {
      const { cookie } = await createSession(app);
      const expected = validationError(
        'id',
        'id must be an integer from 1 to 2147483647',
      );

      const patch = await api()
        .patch(`/api/lists/${id}`)
        .set('Cookie', cookie)
        .send({ name: 'x' });
      const del = await api().delete(`/api/lists/${id}`).set('Cookie', cookie);

      expect(patch.status).toBe(400);
      expect(patch.body).toEqual(expected);
      expect(del.status).toBe(400);
      expect(del.body).toEqual(expected);
    });
  });

  describe('authentication', () => {
    it.each([
      ['GET /api/lists', 'get', '/api/lists'],
      ['POST /api/lists', 'post', '/api/lists'],
      ['PATCH /api/lists/1', 'patch', '/api/lists/1'],
      ['DELETE /api/lists/1', 'delete', '/api/lists/1'],
    ] as const)('returns 401 without a session for %s', async (_l, m, url) => {
      const response = await api()[m](url).send({ name: 'x' });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });
  });

  // Доступ к чужим данным (spec 10.1, часть про списки): чужой список даёт
  // 404, а не 403, и не виден в выдаче.
  describe('access to another user data', () => {
    it("gives B 404 on A's list and leaves it unchanged", async () => {
      const a = await createSession(app);
      const b = await createSession(app);
      const list = await createList(a.cookie, 'A private');
      await createList(b.cookie, 'B own');

      const patch = await api()
        .patch(`/api/lists/${list.id}`)
        .set('Cookie', b.cookie)
        .send({ name: 'Hacked' });
      const del = await api()
        .delete(`/api/lists/${list.id}`)
        .set('Cookie', b.cookie);

      expect(patch.status).toBe(404);
      expect(patch.body).toEqual(LIST_NOT_FOUND);
      expect(del.status).toBe(404);
      expect(del.body).toEqual(LIST_NOT_FOUND);

      const listsOfB = await getLists(b.cookie);
      expect(listsOfB.map((item) => item.name)).toEqual(['B own']);
      expect(await getLists(a.cookie)).toEqual([list]);
    });

    // Владельца и id нельзя передать в теле: лишние поля — 400.
    it.each(['userId', 'id'])(
      'rejects %s in the body and creates nothing',
      async (field) => {
        const a = await createSession(app);
        const b = await createSession(app);

        const response = await api()
          .post('/api/lists')
          .set('Cookie', a.cookie)
          .send({ name: 'Sneaky', [field]: b.user.id });

        expect(response.status).toBe(400);
        expect(response.body.error).toBe('VALIDATION_ERROR');
        expect(await getLists(a.cookie)).toEqual([]);
        expect(await getLists(b.cookie)).toEqual([]);
      },
    );
  });

  // Проверка Origin (spec 7.1): изменяющие запросы с чужого адреса — 403
  // даже с действующей cookie, список не меняется.
  describe('cross-origin requests', () => {
    it('rejects POST, PATCH and DELETE from another origin', async () => {
      const { cookie } = await createSession(app);
      const list = await createList(cookie, 'Mine');
      const foreign = 'http://localhost:5173';

      const create = await api()
        .post('/api/lists')
        .set('Cookie', cookie)
        .set('Origin', foreign)
        .send({ name: 'Forged' });
      const rename = await api()
        .patch(`/api/lists/${list.id}`)
        .set('Cookie', cookie)
        .set('Origin', foreign)
        .send({ name: 'Forged' });
      const remove = await api()
        .delete(`/api/lists/${list.id}`)
        .set('Cookie', cookie)
        .set('Origin', foreign);

      for (const response of [create, rename, remove]) {
        expect(response.status).toBe(403);
        expect(response.body.error).toBe('FORBIDDEN');
      }
      expect(await getLists(cookie)).toEqual([list]);
    });
  });

  describe('user deletion', () => {
    it('removes the lists of a deleted user (cascade)', async () => {
      const { user, cookie } = await createSession(app);
      const other = await createSession(app);
      const list = await createList(cookie, 'Doomed');
      const otherList = await createList(other.cookie, 'Survivor');
      const prisma = app.get(PrismaService);
      expect(await prisma.list.count({ where: { userId: user.id } })).toBe(1);

      await prisma.user.delete({ where: { id: user.id } });

      // Список удалён из базы, чужой список остался.
      expect(
        await prisma.list.findUnique({ where: { id: list.id } }),
      ).toBeNull();
      expect(await getLists(other.cookie)).toEqual([otherList]);
    });
  });
});
