import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import type {
  NotificationItem,
  NotificationSettings,
  NotificationsReason,
  ServerMessage,
  Task,
  TaskList,
} from '@vk-todo/shared';
import request from 'supertest';
import { WebSocket, type RawData } from 'ws';
import { Clock } from '../src/clock/clock.js';
import {
  MAX_CONNECTIONS_PER_USER,
  MAX_PENDING_MESSAGES,
  NotificationsGateway,
  POLICY_VIOLATION_CLOSE_CODE,
} from '../src/notifications/notifications.gateway.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './helpers/app.js';
import { createSession, type TestSession } from './helpers/session.js';

const ORIGIN = 'http://localhost:4200';
const TODAY = '2026-06-15';
const DEFAULT_SETTINGS: NotificationSettings = {
  types: ['overdue', 'due_soon'],
  intervalSec: 60,
};

function rawToString(raw: RawData): string {
  return (
    Array.isArray(raw) ? Buffer.concat(raw) : Buffer.from(raw as Buffer)
  ).toString('utf8');
}

// Клиент WebSocket для тестов: складывает разобранные сообщения в очередь,
// чтобы не потерять сообщения, пришедшие до вызова next().
class TestClient {
  readonly messages: ServerMessage[] = [];
  closeCode: number | null = null;
  private readonly waiters: Array<() => void> = [];
  private readonly closed: Promise<number>;

  constructor(readonly ws: WebSocket) {
    ws.on('message', (raw) => {
      this.messages.push(JSON.parse(rawToString(raw)) as ServerMessage);
      this.waiters.splice(0).forEach((wake) => wake());
    });
    this.closed = new Promise((resolve) => {
      ws.on('close', (code) => {
        this.closeCode = code;
        resolve(code);
        this.waiters.splice(0).forEach((wake) => wake());
      });
    });
  }

  // Следующее сообщение; по таймауту тест падает.
  async next(timeoutMs = 3000): Promise<ServerMessage> {
    const deadline = Date.now() + timeoutMs;
    while (this.messages.length === 0) {
      const left = deadline - Date.now();
      if (left <= 0) {
        throw new Error('Timed out waiting for a WebSocket message');
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }

    return this.messages.shift() as ServerMessage;
  }

  async nextNotifications(
    reason: NotificationsReason,
  ): Promise<NotificationItem[]> {
    const message = await this.next();
    if (message.event !== 'notifications') {
      throw new Error(`Expected notifications, got ${JSON.stringify(message)}`);
    }
    expect(message.data.reason).toBe(reason);

    return message.data.items;
  }

  async nextSubscribed(): Promise<NotificationSettings> {
    const message = await this.next();
    if (message.event !== 'subscribed') {
      throw new Error(`Expected subscribed, got ${JSON.stringify(message)}`);
    }

    return message.data;
  }

  // Проверяет, что ничего не пришло, без реального ожидания: пробное
  // неверное сообщение встаёт в очередь соединения после любого начатого
  // тика, поэтому лишний набор пришёл бы раньше ответа error.
  async expectQuiet(): Promise<void> {
    this.send('probe: not json');
    const message = await this.next();
    expect(message.event).toBe('error');
    expect(this.messages).toEqual([]);
  }

  send(message: unknown): void {
    this.ws.send(
      typeof message === 'string' ? message : JSON.stringify(message),
    );
  }

  waitClose(): Promise<number> {
    return this.closed;
  }

  async close(): Promise<void> {
    if (this.closeCode === null) {
      this.ws.close();
      await this.closed;
    }
  }
}

// Уведомления по WebSocket (F5, spec 8, 10.1): подключение, проверка,
// интервал на фейковых таймерах, subscribe, ack, изоляция и ошибки.
describe('Notifications WebSocket (e2e)', () => {
  let app: INestApplication;
  let port: number;
  // Текущий «сегодня»: тесты могут его сдвигать.
  let today = TODAY;
  const clients: TestClient[] = [];

  beforeAll(async () => {
    app = await createTestApp((builder) =>
      builder.overrideProvider(Clock).useValue({ today: () => today }),
    );
    await app.listen(0, '127.0.0.1');
    port = (app.getHttpServer().address() as AddressInfo).port;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    today = TODAY;
  });

  // Сначала закрываем сокеты (останавливаются таймеры), потом возвращаем
  // реальные таймеры.
  afterEach(async () => {
    await Promise.all(clients.splice(0).map((client) => client.close()));
    vi.useRealTimers();
  });

  const api = (): ReturnType<typeof request> => request(app.getHttpServer());

  // Фейкаем только setInterval: сокеты и setTimeout работают как обычно.
  // Вызывать до подключения: gateway ставит таймер при подключении.
  const fakeIntervals = (): void => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  };

  const open = async (
    cookie: string | null,
    origin: string | null = ORIGIN,
  ): Promise<TestClient> => {
    const headers: Record<string, string> = {};
    if (cookie !== null) {
      headers['Cookie'] = cookie;
    }
    if (origin !== null) {
      headers['Origin'] = origin;
    }
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    const client = new TestClient(ws);
    clients.push(client);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', reject);
    });

    return client;
  };

  // Подключение и чтение двух первых сообщений (subscribed и connect).
  const connect = async (
    session: TestSession,
  ): Promise<{
    client: TestClient;
    settings: NotificationSettings;
    items: NotificationItem[];
  }> => {
    const client = await open(session.cookie);
    const settings = await client.nextSubscribed();
    const items = await client.nextNotifications('connect');

    return { client, settings, items };
  };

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

  const patchTask = async (
    cookie: string,
    taskId: number,
    body: Record<string, unknown>,
  ): Promise<void> => {
    const response = await api()
      .patch(`/api/tasks/${taskId}`)
      .set('Cookie', cookie)
      .send(body);
    expect(response.status).toBe(200);
  };

  // Пользователь со списком «Home» и задачей на каждую границу дат.
  const seed = async (): Promise<{
    session: TestSession;
    list: TaskList;
    overdue: Task;
    dueToday: Task;
    dueSoonEdge: Task;
  }> => {
    const session = await createSession(app);
    const list = await createList(session.cookie, 'Home');
    const overdue = await createTask(session.cookie, list.id, {
      title: 'Overdue',
      dueDate: '2026-06-14',
    });
    const dueToday = await createTask(session.cookie, list.id, {
      title: 'Today',
      dueDate: '2026-06-15',
    });
    const dueSoonEdge = await createTask(session.cookie, list.id, {
      title: 'Edge',
      dueDate: '2026-06-18',
    });
    await createTask(session.cookie, list.id, {
      title: 'Too far',
      dueDate: '2026-06-19',
    });
    await createTask(session.cookie, list.id, {
      title: 'Done',
      dueDate: '2026-06-14',
      status: 'DONE',
    });
    await createTask(session.cookie, list.id, { title: 'No date' });

    return { session, list, overdue, dueToday, dueSoonEdge };
  };

  const item = (
    type: 'overdue' | 'due_soon',
    task: Task,
    list: TaskList,
  ): NotificationItem => ({
    id: `${type}:${task.id}:${task.dueDate}`,
    type,
    taskId: task.id,
    taskTitle: task.title,
    listId: list.id,
    listName: list.name,
    dueDate: task.dueDate as string,
  });

  describe('connection', () => {
    // Обязательный тест: subscribed с настройками по умолчанию, затем набор.
    it('sends subscribed and the current set on connect', async () => {
      const { session, list, overdue, dueToday, dueSoonEdge } = await seed();

      const { settings, items } = await connect(session);

      expect(settings).toEqual(DEFAULT_SETTINGS);
      expect(items).toEqual([
        item('overdue', overdue, list),
        item('due_soon', dueToday, list),
        item('due_soon', dueSoonEdge, list),
      ]);
    });

    it('sends an empty set on connect to a user without tasks', async () => {
      const session = await createSession(app);

      const { settings, items } = await connect(session);

      expect(settings).toEqual(DEFAULT_SETTINGS);
      expect(items).toEqual([]);
    });
  });

  describe('close code 4401', () => {
    it('rejects a connection without a cookie', async () => {
      const client = await open(null);

      expect(await client.waitClose()).toBe(4401);
    });

    it('rejects an invalid cookie', async () => {
      const client = await open('todo_session=not-a-jwt');

      expect(await client.waitClose()).toBe(4401);
    });

    it('rejects a foreign Origin', async () => {
      const session = await createSession(app);

      const client = await open(session.cookie, 'http://evil.example');

      expect(await client.waitClose()).toBe(4401);
    });

    it('rejects a connection without Origin', async () => {
      const session = await createSession(app);

      const client = await open(session.cookie, null);

      expect(await client.waitClose()).toBe(4401);
    });
  });

  // Периодическая проверка на фейковых таймерах (spec 10.1, 8.3).
  describe('interval check', () => {
    it('sends a new notification on the interval only once', async () => {
      const session = await createSession(app);
      const list = await createList(session.cookie, 'Work');
      const task = await createTask(session.cookie, list.id, {
        title: 'Later',
        dueDate: '2026-06-20',
      });
      fakeIntervals();
      const { client, items } = await connect(session);
      expect(items).toEqual([]);

      await patchTask(session.cookie, task.id, { dueDate: '2026-06-15' });
      await vi.advanceTimersByTimeAsync(60_000);

      const interval = await client.nextNotifications('interval');
      expect(interval).toEqual([
        item('due_soon', { ...task, dueDate: '2026-06-15' }, list),
      ]);

      // Набор не изменился: следующий тик ничего не шлёт.
      await vi.advanceTimersByTimeAsync(60_000);
      await client.expectQuiet();
    });

    it('sends notifications when today moves forward', async () => {
      const session = await createSession(app);
      const list = await createList(session.cookie);
      const task = await createTask(session.cookie, list.id, {
        title: 'Soon',
        dueDate: '2026-06-20',
      });
      fakeIntervals();
      const { client } = await connect(session);

      today = '2026-06-17';
      await vi.advanceTimersByTimeAsync(60_000);

      const interval = await client.nextNotifications('interval');
      expect(interval.map((entry) => entry.id)).toEqual([
        `due_soon:${task.id}:2026-06-20`,
      ]);
    });

    it('can be driven through the gateway tick', async () => {
      const session = await createSession(app);
      const list = await createList(session.cookie);
      const { client } = await connect(session);
      const task = await createTask(session.cookie, list.id, {
        title: 'Now',
        dueDate: '2026-06-14',
      });

      await app.get(NotificationsGateway).tickAll();

      const interval = await client.nextNotifications('interval');
      expect(interval.map((entry) => entry.taskId)).toEqual([task.id]);
    });
  });

  describe('subscribe', () => {
    it('applies disabled types and saves them for new connections', async () => {
      const { session, list, overdue } = await seed();
      const { client } = await connect(session);

      client.send({
        event: 'subscribe',
        data: { types: ['overdue'], intervalSec: 60 },
      });

      expect(await client.nextSubscribed()).toEqual({
        types: ['overdue'],
        intervalSec: 60,
      });
      expect(await client.nextNotifications('subscribe')).toEqual([
        item('overdue', overdue, list),
      ]);

      const user = await app
        .get(PrismaService)
        .user.findUniqueOrThrow({ where: { id: session.user.id } });
      expect(user.notifyOverdue).toBe(true);
      expect(user.notifyDueSoon).toBe(false);

      const second = await connect(session);
      expect(second.settings).toEqual({ types: ['overdue'], intervalSec: 60 });
      expect(second.items).toEqual([item('overdue', overdue, list)]);
    });

    it('accepts an empty types list and returns an empty set', async () => {
      const { session } = await seed();
      const { client } = await connect(session);

      client.send({
        event: 'subscribe',
        data: { types: [], intervalSec: 30 },
      });

      expect(await client.nextSubscribed()).toEqual({
        types: [],
        intervalSec: 30,
      });
      expect(await client.nextNotifications('subscribe')).toEqual([]);
    });

    // Интервал 300: старые 60 с больше не срабатывают, срабатывает новый.
    it('restarts the timer with the new interval', async () => {
      const session = await createSession(app);
      const list = await createList(session.cookie);
      const task = await createTask(session.cookie, list.id, {
        title: 'Later',
        dueDate: '2026-06-25',
      });
      fakeIntervals();
      const { client } = await connect(session);

      client.send({
        event: 'subscribe',
        data: { types: ['overdue', 'due_soon'], intervalSec: 300 },
      });
      await client.nextSubscribed();
      await client.nextNotifications('subscribe');

      await patchTask(session.cookie, task.id, { dueDate: '2026-06-15' });
      await vi.advanceTimersByTimeAsync(60_000);
      await client.expectQuiet();

      await vi.advanceTimersByTimeAsync(240_000);
      const interval = await client.nextNotifications('interval');
      expect(interval.map((entry) => entry.taskId)).toEqual([task.id]);
    });
  });

  describe('ack', () => {
    it('removes the notification and keeps it gone after reconnect', async () => {
      const { session, list, overdue, dueToday } = await seed();
      const { client } = await connect(session);

      client.send({
        event: 'ack',
        data: { ids: [item('overdue', overdue, list).id] },
      });

      const afterAck = await client.nextNotifications('ack');
      expect(afterAck.map((entry) => entry.taskId)).not.toContain(overdue.id);
      expect(afterAck.map((entry) => entry.taskId)).toContain(dueToday.id);

      const second = await connect(session);
      expect(second.items.map((entry) => entry.taskId)).not.toContain(
        overdue.id,
      );
    });

    it('treats a new due date as a new notification', async () => {
      const { session, overdue } = await seed();
      const { client, items } = await connect(session);
      const old = items.find((entry) => entry.taskId === overdue.id);
      client.send({ event: 'ack', data: { ids: [old?.id] } });
      await client.nextNotifications('ack');

      await patchTask(session.cookie, overdue.id, { dueDate: '2026-06-13' });
      const second = await connect(session);

      const moved = second.items.find((entry) => entry.taskId === overdue.id);
      expect(moved?.id).toBe(`overdue:${overdue.id}:2026-06-13`);
    });

    it('silently ignores unknown ids', async () => {
      const { session } = await seed();
      const { client, items } = await connect(session);

      client.send({
        event: 'ack',
        data: { ids: ['overdue:999999:2020-01-01'] },
      });

      expect(await client.nextNotifications('ack')).toEqual(items);
    });
  });

  // Изоляция пользователей (spec 10.1).
  describe('isolation between users', () => {
    it('never delivers user A notifications to user B', async () => {
      const a = await seed();
      const b = await createSession(app);
      const bList = await createList(b.cookie, 'B list');
      const bTask = await createTask(b.cookie, bList.id, {
        title: 'B task',
        dueDate: '2026-06-14',
      });
      fakeIntervals();
      const empty = await connect(await createSession(app));
      expect(empty.items).toEqual([]);

      const { client, items } = await connect(b);
      expect(items.map((entry) => entry.taskId)).toEqual([bTask.id]);

      // Новая задача A: тик B ничего не присылает.
      await createTask(a.session.cookie, a.list.id, {
        title: 'A new',
        dueDate: '2026-06-14',
      });
      await vi.advanceTimersByTimeAsync(60_000);
      await client.expectQuiet();
    });

    it('ignores ack of another user notification', async () => {
      const a = await seed();
      const b = await createSession(app);
      const bList = await createList(b.cookie);
      await createTask(b.cookie, bList.id, {
        title: 'B task',
        dueDate: '2026-06-14',
      });
      const aItem = item('overdue', a.overdue, a.list);
      const { client: bClient, items: bItems } = await connect(b);

      bClient.send({ event: 'ack', data: { ids: [aItem.id] } });

      expect(await bClient.nextNotifications('ack')).toEqual(bItems);
      const acks = await app.get(PrismaService).notificationAck.count({
        where: { userId: { in: [a.session.user.id, b.user.id] } },
      });
      expect(acks).toBe(0);
      const aConnection = await connect(a.session);
      expect(aConnection.items).toContainEqual(aItem);
    });
  });

  describe('several connections of one user', () => {
    it('applies subscribe from one tab to the other tab', async () => {
      const { session, list, overdue } = await seed();
      const first = await connect(session);
      const second = await connect(session);

      second.client.send({
        event: 'subscribe',
        data: { types: ['overdue'], intervalSec: 300 },
      });

      for (const { client } of [first, second]) {
        expect(await client.nextSubscribed()).toEqual({
          types: ['overdue'],
          intervalSec: 300,
        });
        expect(await client.nextNotifications('subscribe')).toEqual([
          item('overdue', overdue, list),
        ]);
      }
    });

    it('sends the set after ack to every tab', async () => {
      const { session, list, overdue } = await seed();
      const first = await connect(session);
      const second = await connect(session);

      first.client.send({
        event: 'ack',
        data: { ids: [item('overdue', overdue, list).id] },
      });

      for (const { client } of [first, second]) {
        const items = await client.nextNotifications('ack');
        expect(items.map((entry) => entry.taskId)).not.toContain(overdue.id);
      }
    });
  });

  // Пределы против перегрузки одним пользователем (замечания M1 и M2
  // security-reviewer).
  describe('limits', () => {
    it('answers the messages of one connection in order', async () => {
      const { session, list, overdue, dueToday, dueSoonEdge } = await seed();
      const { client } = await connect(session);

      client.send({
        event: 'subscribe',
        data: { types: ['overdue'], intervalSec: 60 },
      });
      client.send({
        event: 'ack',
        data: { ids: [item('overdue', overdue, list).id] },
      });
      client.send({
        event: 'subscribe',
        data: { types: ['overdue', 'due_soon'], intervalSec: 60 },
      });

      expect(await client.nextSubscribed()).toEqual({
        types: ['overdue'],
        intervalSec: 60,
      });
      expect(await client.nextNotifications('subscribe')).toEqual([
        item('overdue', overdue, list),
      ]);
      expect(await client.nextNotifications('ack')).toEqual([]);
      await client.nextSubscribed();
      expect(await client.nextNotifications('subscribe')).toEqual([
        item('due_soon', dueToday, list),
        item('due_soon', dueSoonEdge, list),
      ]);
    });

    it('closes with 1008 when a client floods messages', async () => {
      const session = await createSession(app);
      const { client } = await connect(session);

      for (let i = 0; i < MAX_PENDING_MESSAGES * 3; i++) {
        client.send({
          event: 'subscribe',
          data: { types: ['overdue'], intervalSec: 60 },
        });
      }

      expect(await client.waitClose()).toBe(POLICY_VIOLATION_CLOSE_CODE);
    });

    it('limits the connections of one user and frees a slot on close', async () => {
      const session = await createSession(app);
      const tabs: TestClient[] = [];
      for (let i = 0; i < MAX_CONNECTIONS_PER_USER; i++) {
        tabs.push((await connect(session)).client);
      }

      const extra = await open(session.cookie);
      expect(await extra.waitClose()).toBe(POLICY_VIOLATION_CLOSE_CODE);

      // Предел — на пользователя: другой подключается как обычно.
      const other = await connect(await createSession(app));
      expect(other.settings).toEqual(DEFAULT_SETTINGS);

      await tabs[0].close();
      const again = await connect(session);
      expect(again.settings).toEqual(DEFAULT_SETTINGS);
    });
  });

  describe('invalid messages', () => {
    const deep = (levels: number): unknown =>
      Array.from({ length: levels }).reduce<unknown>((node) => [node], []);

    // Каждое сообщение даёт error, и соединение продолжает работать.
    it.each<[string, unknown, string]>([
      ['broken JSON', '{not json', 'Message is not valid JSON'],
      ['unknown event', { event: 'nope', data: {} }, 'Unknown event'],
      ['not an object', '"hello"', 'Message must be { event, data }'],
      ['an array', [], 'Message must be { event, data }'],
      [
        'extra top-level key',
        { event: 'ack', data: { ids: [] }, extra: 1 },
        'Message must have only event and data',
      ],
      [
        'intervalSec 45',
        { event: 'subscribe', data: { types: [], intervalSec: 45 } },
        'intervalSec must be one of 30, 60, 300',
      ],
      [
        'duplicate types',
        {
          event: 'subscribe',
          data: { types: ['overdue', 'overdue'], intervalSec: 60 },
        },
        'types must not repeat',
      ],
      [
        'unknown type',
        { event: 'subscribe', data: { types: ['x'], intervalSec: 60 } },
        'types must contain only overdue and due_soon',
      ],
      [
        'ids not an array',
        { event: 'ack', data: { ids: 'a' } },
        'ids must be an array',
      ],
      [
        'more than 400 ids',
        {
          event: 'ack',
          data: { ids: Array.from({ length: 401 }, () => 'a') },
        },
        'ids must contain no more than 400 elements',
      ],
      [
        'an unknown field in data, without echoing its name',
        { event: 'ack', data: { ids: [], secretField: 1 } },
        'data has unknown fields',
      ],
      [
        'nesting deeper than 10',
        { event: 'ack', data: { ids: deep(12) } },
        'Message is nested too deeply',
      ],
    ])(
      'answers %s with INVALID_MESSAGE and stays open',
      async (_, message, text) => {
        const session = await createSession(app);
        const { client } = await connect(session);

        client.send(message);

        const error = await client.next();
        expect(error.event).toBe('error');
        if (error.event === 'error') {
          expect(error.data.code).toBe('INVALID_MESSAGE');
          expect(error.data.message).toEqual(expect.stringContaining(text));
        }

        client.send({
          event: 'subscribe',
          data: { types: ['due_soon'], intervalSec: 30 },
        });
        expect(await client.nextSubscribed()).toEqual({
          types: ['due_soon'],
          intervalSec: 30,
        });
      },
    );

    // Предел 16 КБ: ws закрывает соединение с кодом 1009.
    it('closes the socket with 1009 for a message over 16 KB', async () => {
      const session = await createSession(app);
      const { client } = await connect(session);

      client.send(
        JSON.stringify({ event: 'ack', data: { ids: ['a'.repeat(20_000)] } }),
      );

      expect(await client.waitClose()).toBe(1009);
    });
  });
});
