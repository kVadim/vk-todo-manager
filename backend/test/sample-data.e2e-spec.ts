import type { INestApplication } from '@nestjs/common';
import type { Task, TaskList } from '@vk-todo/shared';
import request from 'supertest';
import { Clock } from '../src/clock/clock.js';
import { addDays } from '../src/clock/dates.js';
import { ListsService } from '../src/lists/lists.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './helpers/app.js';
import { createSession } from './helpers/session.js';

const TODAY = '2026-06-15';

const UNAUTHORIZED = {
  statusCode: 401,
  error: 'UNAUTHORIZED',
  message: 'Authentication required',
};

const CONFLICT = {
  statusCode: 409,
  error: 'CONFLICT',
  message: 'Sample data can only be added when you have no lists',
};

// Тестовые данные (F3, spec 7.3): два списка с задачами, сроки считаются от
// «сегодня» из Clock, которое здесь зафиксировано.
describe('Sample data (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp((builder) =>
      builder.overrideProvider(Clock).useValue({ today: () => TODAY }),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  const api = (): ReturnType<typeof request> => request(app.getHttpServer());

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

  describe('creation', () => {
    it('creates Work and Personal lists with counts', async () => {
      const { cookie } = await createSession(app);

      const response = await api()
        .post('/api/sample-data')
        .set('Cookie', cookie);

      expect(response.status).toBe(201);
      expect(response.body).toEqual([
        {
          id: expect.any(Number) as number,
          name: 'Work',
          taskCount: 6,
          openTaskCount: 5,
        },
        {
          id: expect.any(Number) as number,
          name: 'Personal',
          taskCount: 4,
          openTaskCount: 4,
        },
      ]);
      expect(await getLists(cookie)).toEqual(response.body);
    });

    // Относительно TODAY: 2 просроченные (не DONE), 1 на сегодня, 2 в
    // ближайшие три дня, 2 на неделе, остальные позже или без срока.
    it('spreads due dates relative to the fixed today', async () => {
      const { cookie } = await createSession(app);
      const created = await api()
        .post('/api/sample-data')
        .set('Cookie', cookie);
      const [work, personal] = created.body as TaskList[];

      const workTasks = await getTasks(cookie, work.id);
      const personalTasks = await getTasks(cookie, personal.id);
      const all = [...workTasks, ...personalTasks];

      expect(
        workTasks
          .map((t) => t.dueDate)
          .sort((x, y) => String(x).localeCompare(String(y))),
      ).toEqual([-3, -1, 0, 1, 5, 14].map((n) => addDays(TODAY, n)));
      expect(personalTasks.map((t) => t.dueDate)).toEqual(
        [3, 6, 14].map((n) => addDays(TODAY, n)).concat([null as never]),
      );

      const dated = all.filter((t) => t.dueDate !== null);
      const overdue = dated.filter((t) => (t.dueDate as string) < TODAY);
      expect(overdue).toHaveLength(2);
      expect(overdue.every((t) => t.status !== 'DONE')).toBe(true);
      expect(dated.filter((t) => t.dueDate === TODAY)).toHaveLength(1);

      const inRange = (from: number, to: number): Task[] =>
        dated.filter(
          (t) =>
            (t.dueDate as string) >= addDays(TODAY, from) &&
            (t.dueDate as string) <= addDays(TODAY, to),
        );
      // +1 и +3; +5 и +6.
      expect(inRange(1, 3)).toHaveLength(2);
      expect(inRange(4, 6)).toHaveLength(2);
      // +14 (дважды) и задача без срока.
      expect(
        all.filter((t) => t.dueDate === null || t.dueDate > addDays(TODAY, 6)),
      ).toHaveLength(3);

      // Единственная DONE-задача — с датой +14 в Work.
      const done = all.filter((t) => t.status === 'DONE');
      expect(done).toHaveLength(1);
      expect(done[0].dueDate).toBe(addDays(TODAY, 14));
    });

    it('sets the status IN_PROGRESS on the earliest overdue task', async () => {
      const { cookie } = await createSession(app);
      const created = await api()
        .post('/api/sample-data')
        .set('Cookie', cookie);
      const [work] = created.body as TaskList[];

      const tasks = await getTasks(cookie, work.id);

      const oldest = tasks.find((t) => t.dueDate === addDays(TODAY, -3));
      const yesterday = tasks.find((t) => t.dueDate === addDays(TODAY, -1));
      expect(oldest?.status).toBe('IN_PROGRESS');
      expect(yesterday?.status).toBe('TODO');
    });

    // L4: userId каждой задачи — тот же пользователь, что и у списков.
    it('makes the user the owner of every sample task', async () => {
      const { user, cookie } = await createSession(app);
      const created = await api()
        .post('/api/sample-data')
        .set('Cookie', cookie);
      const listIds = (created.body as TaskList[]).map((list) => list.id);

      const rows = await app.get(PrismaService).task.findMany({
        where: { listId: { in: listIds } },
      });

      expect(rows).toHaveLength(10);
      expect(rows.every((row) => row.userId === user.id)).toBe(true);
    });
  });

  describe('conflicts', () => {
    it('returns 409 on a second call and adds nothing', async () => {
      const { cookie } = await createSession(app);
      const first = await api().post('/api/sample-data').set('Cookie', cookie);
      expect(first.status).toBe(201);

      const second = await api().post('/api/sample-data').set('Cookie', cookie);

      expect(second.status).toBe(409);
      expect(second.body).toEqual(CONFLICT);
      expect(await getLists(cookie)).toEqual(first.body);
    });

    it('returns 409 for a user who already has a list', async () => {
      const { cookie } = await createSession(app);
      const own = await api()
        .post('/api/lists')
        .set('Cookie', cookie)
        .send({ name: 'Mine' });
      expect(own.status).toBe(201);

      const response = await api()
        .post('/api/sample-data')
        .set('Cookie', cookie);

      expect(response.status).toBe(409);
      expect(response.body).toEqual(CONFLICT);
      expect(await getLists(cookie)).toEqual([own.body]);
    });

    // Без защиты оба запроса видели бы «списков нет» и создали данные
    // дважды. Первый запрос держим после проверки, перед созданием списков.
    it('creates the data once for two simultaneous requests', async () => {
      const { cookie } = await createSession(app);
      const lists = app.get(ListsService);
      const create = lists.create.bind(lists);
      let reached = (): void => {};
      const atCreate = new Promise<void>((resolve) => {
        reached = resolve;
      });
      let release = (): void => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const spy = vi
        .spyOn(lists, 'create')
        .mockImplementationOnce(async (userId, name) => {
          reached();
          await gate;
          return create(userId, name);
        });

      const first = api()
        .post('/api/sample-data')
        .set('Cookie', cookie)
        .then((response) => response);
      await atCreate;
      const second = await api().post('/api/sample-data').set('Cookie', cookie);
      release();
      const firstResponse = await first;
      spy.mockRestore();

      expect(firstResponse.status).toBe(201);
      expect(second.status).toBe(409);
      expect(second.body).toEqual(CONFLICT);
      expect(await getLists(cookie)).toHaveLength(2);
    });

    it('does not depend on lists of another user', async () => {
      const a = await createSession(app);
      const b = await createSession(app);
      await api().post('/api/sample-data').set('Cookie', a.cookie);

      const response = await api()
        .post('/api/sample-data')
        .set('Cookie', b.cookie);

      expect(response.status).toBe(201);
      expect(await getLists(b.cookie)).toHaveLength(2);
    });
  });

  describe('authentication', () => {
    it('returns 401 without a session', async () => {
      const response = await api().post('/api/sample-data');

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });

    // Проверка Origin (spec 7.1): 403 даже с действующей cookie.
    it('returns 403 for a request from another origin', async () => {
      const { cookie } = await createSession(app);

      const response = await api()
        .post('/api/sample-data')
        .set('Cookie', cookie)
        .set('Origin', 'http://localhost:5173');

      expect(response.status).toBe(403);
      expect(response.body.error).toBe('FORBIDDEN');
      expect(await getLists(cookie)).toEqual([]);
    });
  });
});
