import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type {
  NotificationItem,
  NotificationSettings,
  ServerMessage,
} from '@vk-todo/shared';
import { AuthService } from './auth.service';
import {
  MAX_ACK_IDS,
  MAX_RETRY_MS,
  NotificationsSocket,
  WEB_SOCKET_FACTORY,
  type NotificationsBatch,
} from './notifications-socket';

const ITEM: NotificationItem = {
  id: 'overdue:1:2026-12-01',
  type: 'overdue',
  taskId: 1,
  taskTitle: 'Pay rent',
  listId: 7,
  listName: 'Home',
  dueDate: '2026-12-01',
};
const SETTINGS: NotificationSettings = {
  types: ['overdue', 'due_soon'],
  intervalSec: 60,
};

// Управляемый сокет: тест сам вызывает onopen, onmessage и onclose.
class FakeSocket extends EventTarget implements WebSocket {
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  binaryType: BinaryType = 'blob';
  bufferedAmount = 0;
  extensions = '';
  protocol = '';
  readyState: WebSocket['readyState'] = 0;
  onopen: WebSocket['onopen'] = null;
  onmessage: WebSocket['onmessage'] = null;
  onclose: WebSocket['onclose'] = null;
  onerror: WebSocket['onerror'] = null;
  readonly send = vi.fn<WebSocket['send']>();
  readonly close = vi.fn<WebSocket['close']>();

  constructor(readonly url: string) {
    super();
  }

  open(): void {
    this.readyState = this.OPEN;
    this.onopen?.(new Event('open'));
  }

  receive(message: ServerMessage): void {
    this.receiveRaw(JSON.stringify(message));
  }

  receiveRaw(data: string): void {
    this.onmessage?.(new MessageEvent('message', { data }));
  }

  drop(code: number): void {
    this.readyState = this.CLOSED;
    this.onclose?.(new CloseEvent('close', { code }));
  }
}

// WebSocket-клиент уведомлений (spec 8.6): состояние, переподключение,
// отправка сообщений и выход по 4401.
describe('NotificationsSocket', () => {
  const auth = { clear: vi.fn<AuthService['clear']>() };
  const router = { navigateByUrl: vi.fn<Router['navigateByUrl']>() };
  let sockets: FakeSocket[];
  let service: NotificationsSocket;

  function lastSocket(): FakeSocket {
    return sockets[sockets.length - 1];
  }

  // Обрыв: до истечения задержки нового сокета нет, после — есть.
  function dropAndWait(delayMs: number): void {
    const count = sockets.length;
    lastSocket().drop(1006);
    vi.advanceTimersByTime(delayMs - 1);
    expect(sockets).toHaveLength(count);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(count + 1);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    auth.clear.mockReset();
    router.navigateByUrl.mockReset();
    router.navigateByUrl.mockResolvedValue(true);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
        {
          provide: DOCUMENT,
          useValue: {
            location: { protocol: 'http:', host: 'localhost:4200' },
          } as Document,
        },
        {
          provide: WEB_SOCKET_FACTORY,
          useValue: (url: string): WebSocket => {
            const socket = new FakeSocket(url);
            sockets.push(socket);

            return socket;
          },
        },
      ],
    });
    service = TestBed.inject(NotificationsSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens one socket to /ws of the current host', () => {
    service.connect();
    service.connect();

    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe('ws://localhost:4200/ws');
  });

  it('goes connecting, live, reconnecting', () => {
    service.connect();
    expect(service.status()).toBe('connecting');

    lastSocket().open();
    expect(service.status()).toBe('live');

    lastSocket().drop(1006);
    expect(service.status()).toBe('reconnecting');
  });

  // Задержки 1, 2, 4 … 30 секунд, дальше не растут (spec 8.6).
  it('doubles the reconnect delay up to the maximum', () => {
    service.connect();

    [1000, 2000, 4000, 8000, 16_000, MAX_RETRY_MS, MAX_RETRY_MS].forEach(
      (delay) => dropAndWait(delay),
    );
  });

  it('resets the reconnect delay after a successful open', () => {
    service.connect();
    dropAndWait(1000);
    dropAndWait(2000);
    lastSocket().open();

    dropAndWait(1000);
  });

  it('keeps the settings from subscribed', () => {
    service.connect();

    lastSocket().receive({ event: 'subscribed', data: SETTINGS });

    expect(service.settings()).toEqual(SETTINGS);
  });

  // Два набора подряд оба доходят до подписчиков (toast на каждый).
  it('sets the notifications and emits every batch', () => {
    const batches: NotificationsBatch[] = [];
    service.batches.subscribe((batch) => batches.push(batch));
    service.connect();
    const first: NotificationsBatch = { reason: 'connect', items: [ITEM] };
    const second: NotificationsBatch = { reason: 'ack', items: [] };

    lastSocket().receive({ event: 'notifications', data: first });
    lastSocket().receive({ event: 'notifications', data: second });

    expect(batches).toEqual([first, second]);
    expect(service.notifications()).toEqual([]);
  });

  it('ignores invalid JSON and unknown events', () => {
    const batches: NotificationsBatch[] = [];
    service.batches.subscribe((batch) => batches.push(batch));
    service.connect();

    lastSocket().receiveRaw('{not json');
    lastSocket().receiveRaw(JSON.stringify({ event: 'other', data: 1 }));
    lastSocket().receiveRaw(JSON.stringify({ event: 'notifications' }));

    expect(batches).toEqual([]);
    expect(service.settings()).toBeNull();
    expect(service.notifications()).toEqual([]);
  });

  it('sends subscribe and ack as JSON while the socket is open', () => {
    service.connect();
    lastSocket().open();

    service.subscribe(SETTINGS);
    service.ack([ITEM.id]);

    expect(lastSocket().send.mock.calls).toEqual([
      [JSON.stringify({ event: 'subscribe', data: SETTINGS })],
      [JSON.stringify({ event: 'ack', data: { ids: [ITEM.id] } })],
    ]);
  });

  it('sends nothing before the socket is open', () => {
    service.connect();

    service.subscribe(SETTINGS);
    service.ack([ITEM.id]);

    expect(lastSocket().send).not.toHaveBeenCalled();
  });

  it('sends nothing for an empty ack', () => {
    service.connect();
    lastSocket().open();

    service.ack([]);

    expect(lastSocket().send).not.toHaveBeenCalled();
  });

  // Предел сервера — 400 id в одном ack (spec 8.5).
  it('splits a large ack into messages of at most 400 ids', () => {
    service.connect();
    lastSocket().open();
    const ids = Array.from(
      { length: MAX_ACK_IDS * 2 + 100 },
      (_, index) => `overdue:${index}:2026-12-01`,
    );

    service.ack(ids);

    const sent = lastSocket().send.mock.calls.map(
      (call) => JSON.parse(call[0] as string).data.ids as string[],
    );
    expect(sent.map((chunk) => chunk.length)).toEqual([
      MAX_ACK_IDS,
      MAX_ACK_IDS,
      100,
    ]);
    expect(sent.flat()).toEqual(ids);
  });

  it('goes to /login without reconnecting on close code 4401', () => {
    service.connect();
    lastSocket().open();

    lastSocket().drop(4401);
    vi.advanceTimersByTime(MAX_RETRY_MS * 2);

    expect(auth.clear).toHaveBeenCalledOnce();
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/login');
    expect(sockets).toHaveLength(1);
  });

  it('closes with 1000 and resets the state on disconnect', () => {
    service.connect();
    const socket = lastSocket();
    socket.open();
    socket.receive({ event: 'subscribed', data: SETTINGS });
    socket.receive({
      event: 'notifications',
      data: { reason: 'connect', items: [ITEM] },
    });

    service.disconnect();

    expect(socket.close).toHaveBeenCalledExactlyOnceWith(1000);
    expect(service.notifications()).toEqual([]);
    expect(service.settings()).toBeNull();
    expect(service.status()).toBe('connecting');
  });

  it('ignores the old socket and does not reconnect after disconnect', () => {
    service.connect();
    const socket = lastSocket();
    socket.open();
    service.disconnect();

    socket.receive({ event: 'subscribed', data: SETTINGS });
    socket.open();
    socket.drop(1006);
    vi.advanceTimersByTime(MAX_RETRY_MS * 2);

    expect(service.settings()).toBeNull();
    expect(service.status()).toBe('connecting');
    expect(sockets).toHaveLength(1);
  });
});
