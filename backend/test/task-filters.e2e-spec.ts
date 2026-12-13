import type { INestApplication } from '@nestjs/common';
import type { Task, TaskList } from '@vk-todo/shared';
import request from 'supertest';
import { Clock } from '../src/clock/clock.js';
import { createTestApp } from './helpers/app.js';
import { createSession } from './helpers/session.js';

describe('Task search and filters (e2e)', () => {
  let app: INestApplication;
  let today = '2026-06-15';

  beforeAll(async () => {
    app = await createTestApp((builder) =>
      builder.overrideProvider(Clock).useValue({ today: () => today }),
    );
  });

  beforeEach(() => {
    today = '2026-06-15';
  });

  afterAll(async () => {
    await app.close();
  });

  const api = (): ReturnType<typeof request> => request(app.getHttpServer());

  const createList = async (cookie: string): Promise<TaskList> => {
    const response = await api()
      .post('/api/lists')
      .set('Cookie', cookie)
      .send({ name: 'List' });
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

  const setup = async (): Promise<{ cookie: string; list: TaskList }> => {
    const { cookie } = await createSession(app);

    return { cookie, list: await createList(cookie) };
  };

  const inList = async (
    cookie: string,
    listId: number,
    query = '',
  ): Promise<Task[]> => {
    const response = await api()
      .get(`/api/lists/${listId}/tasks?${query}`)
      .set('Cookie', cookie);
    expect(response.status).toBe(200);

    return response.body as Task[];
  };

  const inAll = async (cookie: string, query = ''): Promise<Task[]> => {
    const response = await api()
      .get(`/api/tasks?${query}`)
      .set('Cookie', cookie);
    expect(response.status).toBe(200);

    return response.body as Task[];
  };

  const titles = (tasks: Task[]): string[] => tasks.map((t) => t.title).sort();

  const expectTitles = async (
    cookie: string,
    listId: number,
    query: string,
    expected: string[],
  ): Promise<void> => {
    expect(titles(await inList(cookie, listId, query))).toEqual(
      [...expected].sort(),
    );
    expect(titles(await inAll(cookie, query))).toEqual([...expected].sort());
  };

  describe('due boundaries', () => {
    const seedDue = async (): Promise<{ cookie: string; list: TaskList }> => {
      const ctx = await setup();
      const { cookie, list } = ctx;
      await createTask(cookie, list.id, {
        title: 'yesterday',
        dueDate: '2026-06-14',
      });
      await createTask(cookie, list.id, {
        title: 'today',
        dueDate: '2026-06-15',
      });
      await createTask(cookie, list.id, {
        title: 'plus6',
        dueDate: '2026-06-21',
      });
      await createTask(cookie, list.id, {
        title: 'plus7',
        dueDate: '2026-06-22',
      });
      await createTask(cookie, list.id, { title: 'nodate' });
      await createTask(cookie, list.id, {
        title: 'done-yesterday',
        dueDate: '2026-06-14',
        status: 'DONE',
      });
      await createTask(cookie, list.id, {
        title: 'done-today',
        dueDate: '2026-06-15',
        status: 'DONE',
      });

      return ctx;
    };

    it('overdue returns only open tasks before today', async () => {
      const { cookie, list } = await seedDue();

      await expectTitles(cookie, list.id, 'due=overdue', ['yesterday']);
    });

    it('today returns tasks due today, DONE included', async () => {
      const { cookie, list } = await seedDue();

      await expectTitles(cookie, list.id, 'due=today', ['today', 'done-today']);
    });

    it('week returns today..today+6 inclusive, DONE included', async () => {
      const { cookie, list } = await seedDue();

      await expectTitles(cookie, list.id, 'due=week', [
        'today',
        'plus6',
        'done-today',
      ]);
    });

    it('all and no parameter return everything, including no due date', async () => {
      const { cookie, list } = await seedDue();
      const everything = [
        'yesterday',
        'today',
        'plus6',
        'plus7',
        'nodate',
        'done-yesterday',
        'done-today',
      ];

      await expectTitles(cookie, list.id, 'due=all', everything);
      await expectTitles(cookie, list.id, '', everything);
    });

    it('week crosses a year boundary', async () => {
      today = '2026-12-28';
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, {
        title: 'in',
        dueDate: '2027-01-03',
      });
      await createTask(cookie, list.id, {
        title: 'out',
        dueDate: '2027-01-04',
      });

      await expectTitles(cookie, list.id, 'due=week', ['in']);
    });

    it('week crosses a month boundary', async () => {
      today = '2026-02-25';
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, {
        title: 'in',
        dueDate: '2026-03-03',
      });
      await createTask(cookie, list.id, {
        title: 'out',
        dueDate: '2026-03-04',
      });

      await expectTitles(cookie, list.id, 'due=week', ['in']);
    });
  });

  describe('search', () => {
    // Cyrillic test strings as \u escapes, so the source stays ASCII.
    const MIXED_CASE_TITLE =
      '\u041f\u0440\u0438\u0432\u0435\u0442 \u041c\u0418\u0420';
    const TITLE_FIRST_WORD_LOWER = '\u043f\u0440\u0438\u0432\u0435\u0442';
    const TITLE_SECOND_WORD_UPPER = '\u041c\u0418\u0420';
    const OTHER_TITLE = '\u0414\u0440\u0443\u0433\u043e\u0435';
    const LOWERCASE_DESCRIPTION =
      '\u043a\u0443\u043f\u0438\u0442\u044c \u043c\u043e\u043b\u043e\u043a\u043e';
    const DESCRIPTION_WORD_UPPER = '\u041c\u041e\u041b\u041e\u041a\u041e';

    it('is case-insensitive for Cyrillic in the title', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, { title: MIXED_CASE_TITLE });
      await createTask(cookie, list.id, { title: OTHER_TITLE });

      await expectTitles(
        cookie,
        list.id,
        `search=${encodeURIComponent(TITLE_FIRST_WORD_LOWER)}`,
        [MIXED_CASE_TITLE],
      );
      await expectTitles(
        cookie,
        list.id,
        `search=${encodeURIComponent(TITLE_SECOND_WORD_UPPER)}`,
        [MIXED_CASE_TITLE],
      );
    });

    it('finds an uppercase Cyrillic word in a lowercase description', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, {
        title: 'one',
        description: LOWERCASE_DESCRIPTION,
      });
      await createTask(cookie, list.id, { title: 'two' });

      await expectTitles(
        cookie,
        list.id,
        `search=${encodeURIComponent(DESCRIPTION_WORD_UPPER)}`,
        ['one'],
      );
    });

    it('searches the description and a substring in the middle of a word', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, {
        title: 'alpha',
        description: 'contains Needle inside',
      });
      await createTask(cookie, list.id, { title: 'internationalization' });
      await createTask(cookie, list.id, { title: 'beta' });

      await expectTitles(cookie, list.id, 'search=needle', ['alpha']);
      await expectTitles(cookie, list.id, 'search=nation', [
        'internationalization',
      ]);
    });

    it('ignores spaces around the query', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, { title: 'Groceries' });
      await createTask(cookie, list.id, { title: 'Other' });

      await expectTitles(cookie, list.id, 'search=%20%20grocer%20%20', [
        'Groceries',
      ]);
    });

    it('treats a query of only spaces as no condition', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, { title: 'one' });
      await createTask(cookie, list.id, { title: 'two' });

      await expectTitles(cookie, list.id, 'search=%20%20%20', ['one', 'two']);
    });

    it('treats % literally', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, { title: 'Discount 50% off' });
      await createTask(cookie, list.id, { title: 'Version 500' });

      await expectTitles(cookie, list.id, 'search=50%25', ['Discount 50% off']);
      await expectTitles(cookie, list.id, 'search=%25', ['Discount 50% off']);
    });

    it('treats _ literally', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, { title: 'a_c' });
      await createTask(cookie, list.id, { title: 'abc' });

      await expectTitles(cookie, list.id, 'search=a_c', ['a_c']);
      await expectTitles(cookie, list.id, 'search=_', ['a_c']);
    });

    it('returns an empty array when nothing matches', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, { title: 'something' });

      expect(await inList(cookie, list.id, 'search=nomatchxyz')).toEqual([]);
      expect(await inAll(cookie, 'search=nomatchxyz')).toEqual([]);
    });
  });

  describe('status, priority and combinations', () => {
    it('filters by status', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, { title: 't1' });
      await createTask(cookie, list.id, { title: 't2', status: 'IN_PROGRESS' });
      await createTask(cookie, list.id, { title: 't3', status: 'DONE' });

      await expectTitles(cookie, list.id, 'status=TODO', ['t1']);
      await expectTitles(cookie, list.id, 'status=IN_PROGRESS', ['t2']);
      await expectTitles(cookie, list.id, 'status=DONE', ['t3']);
    });

    it('filters by priority', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, { title: 'lo', priority: 'LOW' });
      await createTask(cookie, list.id, { title: 'me' });
      await createTask(cookie, list.id, { title: 'hi', priority: 'HIGH' });

      await expectTitles(cookie, list.id, 'priority=LOW', ['lo']);
      await expectTitles(cookie, list.id, 'priority=MEDIUM', ['me']);
      await expectTitles(cookie, list.id, 'priority=HIGH', ['hi']);
    });

    it('combines all parameters with AND', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, {
        title: 'Report match',
        priority: 'HIGH',
        status: 'TODO',
        dueDate: '2026-06-16',
      });
      await createTask(cookie, list.id, {
        title: 'Report wrong priority',
        priority: 'LOW',
        dueDate: '2026-06-16',
      });
      await createTask(cookie, list.id, {
        title: 'Report wrong status',
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        dueDate: '2026-06-16',
      });
      await createTask(cookie, list.id, {
        title: 'Report wrong due',
        priority: 'HIGH',
        dueDate: '2026-07-30',
      });
      await createTask(cookie, list.id, {
        title: 'Other',
        priority: 'HIGH',
        dueDate: '2026-06-16',
      });

      await expectTitles(
        cookie,
        list.id,
        'search=report&status=TODO&priority=HIGH&due=week',
        ['Report match'],
      );
    });

    it('status=DONE with due=overdue returns nothing', async () => {
      const { cookie, list } = await setup();
      await createTask(cookie, list.id, {
        title: 'done late',
        status: 'DONE',
        dueDate: '2026-06-01',
      });
      await createTask(cookie, list.id, {
        title: 'open late',
        dueDate: '2026-06-01',
      });

      expect(await inList(cookie, list.id, 'status=DONE&due=overdue')).toEqual(
        [],
      );
      expect(await inAll(cookie, 'status=DONE&due=overdue')).toEqual([]);
      await expectTitles(cookie, list.id, 'status=TODO&due=overdue', [
        'open late',
      ]);
    });
  });

  describe('query validation', () => {
    const fieldsOf = (body: unknown): string[] =>
      (body as { details: Array<{ field: string }> }).details.map(
        (d) => d.field,
      );

    const cases: Array<[string, string, string]> = [
      ['unknown status', 'status=BLOCKED', 'status'],
      ['lowercase status', 'status=todo', 'status'],
      ['unknown priority', 'priority=URGENT', 'priority'],
      ['unknown due', 'due=tomorrow', 'due'],
      ['empty status', 'status=', 'status'],
      ['empty priority', 'priority=', 'priority'],
      ['empty due', 'due=', 'due'],
      ['repeated status', 'status=TODO&status=DONE', 'status'],
      ['search longer than 200', `search=${'a'.repeat(201)}`, 'search'],
      ['unknown parameter', 'page=2', 'page'],
    ];

    it.each(cases)(
      'returns 400 VALIDATION_ERROR on both endpoints for %s',
      async (_name, query, field) => {
        const { cookie, list } = await setup();

        for (const url of [`/api/lists/${list.id}/tasks`, '/api/tasks']) {
          const response = await api()
            .get(`${url}?${query}`)
            .set('Cookie', cookie);

          expect(response.status).toBe(400);
          expect(response.body.error).toBe('VALIDATION_ERROR');
          expect(fieldsOf(response.body)).toContain(field);
        }
      },
    );

    it('accepts a search of exactly 200 characters', async () => {
      const { cookie, list } = await setup();

      expect(
        await inList(cookie, list.id, `search=${'a'.repeat(200)}`),
      ).toEqual([]);
      expect(await inAll(cookie, `search=${'a'.repeat(200)}`)).toEqual([]);
    });
  });

  describe('GET /api/tasks', () => {
    it('returns tasks of all lists in spec 7.4 order, not grouped by list', async () => {
      const { cookie, list: list1 } = await setup();
      const list2 = await createList(cookie);
      const c = await createTask(cookie, list1.id, {
        title: 'c-no-date',
      });
      const d = await createTask(cookie, list2.id, {
        title: 'd-done',
        status: 'DONE',
        dueDate: '2026-06-01',
      });
      const b = await createTask(cookie, list1.id, {
        title: 'b-later',
        dueDate: '2026-06-20',
      });
      const a2 = await createTask(cookie, list2.id, {
        title: 'a2-same-day-high',
        dueDate: '2026-06-10',
        priority: 'HIGH',
      });
      const a1 = await createTask(cookie, list1.id, {
        title: 'a1-same-day-low',
        dueDate: '2026-06-10',
        priority: 'LOW',
      });

      const result = await inAll(cookie);

      expect(result.map((t) => t.id)).toEqual([a2.id, a1.id, b.id, c.id, d.id]);
      expect(result.map((t) => t.listId)).toEqual([
        list2.id,
        list1.id,
        list1.id,
        list1.id,
        list2.id,
      ]);
    });

    it('applies the same filters across lists', async () => {
      const { cookie, list: list1 } = await setup();
      const list2 = await createList(cookie);
      await createTask(cookie, list1.id, { title: 'x1', priority: 'HIGH' });
      await createTask(cookie, list2.id, { title: 'x2', priority: 'HIGH' });
      await createTask(cookie, list2.id, { title: 'x3', priority: 'LOW' });

      expect(titles(await inAll(cookie, 'priority=HIGH'))).toEqual([
        'x1',
        'x2',
      ]);
    });

    it('list filters return only tasks of that list', async () => {
      const { cookie, list: list1 } = await setup();
      const list2 = await createList(cookie);
      await createTask(cookie, list1.id, { title: 'shared word one' });
      await createTask(cookie, list2.id, { title: 'shared word two' });

      expect(titles(await inList(cookie, list1.id, 'search=shared'))).toEqual([
        'shared word one',
      ]);
      expect(titles(await inList(cookie, list2.id, 'search=shared'))).toEqual([
        'shared word two',
      ]);
      expect(titles(await inAll(cookie, 'search=shared'))).toEqual([
        'shared word one',
        'shared word two',
      ]);
    });

    it('returns 401 without a session', async () => {
      const response = await api().get('/api/tasks');

      expect(response.status).toBe(401);
    });
  });

  describe('isolation', () => {
    it('does not leak tasks between users in GET /api/tasks', async () => {
      const a = await setup();
      const b = await setup();
      const aTask = await createTask(a.cookie, a.list.id, {
        title: 'Secret alpha task',
        dueDate: '2026-06-15',
        priority: 'HIGH',
      });
      const bTask = await createTask(b.cookie, b.list.id, {
        title: 'Beta own task',
        dueDate: '2026-06-15',
      });

      const bAll = await inAll(b.cookie);
      expect(bAll.map((t) => t.id)).toEqual([bTask.id]);
      expect(await inAll(b.cookie, 'search=secret')).toEqual([]);
      expect(await inAll(b.cookie, 'due=today&status=TODO')).toEqual([bTask]);
      expect(await inAll(b.cookie, 'due=week')).toEqual([bTask]);
      expect(await inAll(b.cookie, 'priority=HIGH')).toEqual([]);

      const aAll = await inAll(a.cookie);
      expect(aAll.map((t) => t.id)).toEqual([aTask.id]);
      expect(await inAll(a.cookie, 'search=beta')).toEqual([]);
    });

    it('returns 404 for a filtered GET on another user list', async () => {
      const a = await setup();
      const b = await setup();
      await createTask(a.cookie, a.list.id, { title: 'mine' });

      for (const query of ['', 'search=mine', 'status=TODO&due=all']) {
        const response = await api()
          .get(`/api/lists/${a.list.id}/tasks?${query}`)
          .set('Cookie', b.cookie);

        expect(response.status).toBe(404);
        expect(response.body.error).toBe('NOT_FOUND');
      }
    });
  });
});
