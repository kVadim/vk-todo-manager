import { DOCUMENT } from '@angular/common';
import {
  inject,
  Injectable,
  InjectionToken,
  signal,
  type Signal,
} from '@angular/core';
import { Router } from '@angular/router';
import type {
  ClientMessage,
  NotificationItem,
  NotificationSettings,
  NotificationsReason,
  ServerMessage,
} from '@vk-todo/shared';
import { Subject, type Observable } from 'rxjs';
import { AuthService } from './auth.service';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting';

// Набор уведомлений вместе с причиной: по ней NotificationToasts решает,
// какие toast показать (spec 9.5).
export interface NotificationsBatch {
  reason: NotificationsReason;
  items: NotificationItem[];
}

// Создание сокета. Токен нужен тестам: они подменяют WebSocket своим
// классом.
export const WEB_SOCKET_FACTORY = new InjectionToken<
  (url: string) => WebSocket
>('WEB_SOCKET_FACTORY', {
  providedIn: 'root',
  factory: () => (url: string) => new WebSocket(url),
});

// Сервер закрывает соединение этим кодом без cookie сессии (spec 8.1).
export const UNAUTHORIZED_CLOSE_CODE = 4401;
// Задержки переподключения: 1, 2, 4 … но не больше 30 секунд (spec 8.6).
export const FIRST_RETRY_MS = 1000;
export const MAX_RETRY_MS = 30_000;
// Сервер принимает в одном ack не больше 400 id (spec 8.5): больше не
// поместилось бы в предел 16 КБ на сообщение.
export const MAX_ACK_IDS = 400;

// Соединение с /ws (spec 8.6). Подключается, когда Shell создан (пользователь
// вошёл), и отключается при его уничтожении. Сигналы — текущий набор,
// настройки и состояние соединения; каждый набор с причиной — в batches.
@Injectable({ providedIn: 'root' })
export class NotificationsSocket {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly createSocket = inject(WEB_SOCKET_FACTORY);

  private readonly statusState = signal<ConnectionStatus>('connecting');
  private readonly notificationsState = signal<NotificationItem[]>([]);
  private readonly settingsState = signal<NotificationSettings | null>(null);
  // Subject, а не сигнал: два набора подряд в одном такте сигнал склеил бы,
  // и toast для первого пропал бы.
  private readonly batchesSubject = new Subject<NotificationsBatch>();

  readonly status: Signal<ConnectionStatus> = this.statusState.asReadonly();
  readonly notifications: Signal<NotificationItem[]> =
    this.notificationsState.asReadonly();
  // null — настроек ещё нет: subscribed не пришёл.
  readonly settings: Signal<NotificationSettings | null> =
    this.settingsState.asReadonly();
  readonly batches: Observable<NotificationsBatch> =
    this.batchesSubject.asObservable();

  private socket: WebSocket | null = null;
  // Соединение нужно: после disconnect() переподключения нет.
  private active = false;
  private retryDelay = FIRST_RETRY_MS;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  connect(): void {
    if (this.active) {
      return;
    }

    this.active = true;
    this.retryDelay = FIRST_RETRY_MS;
    this.statusState.set('connecting');
    this.open();
  }

  // Выход: закрыть соединение, забыть набор и настройки.
  disconnect(): void {
    this.active = false;
    clearTimeout(this.retryTimer);

    const socket = this.socket;
    this.socket = null;
    socket?.close(1000);

    this.statusState.set('connecting');
    this.notificationsState.set([]);
    this.settingsState.set(null);
  }

  subscribe(settings: NotificationSettings): void {
    this.send({ event: 'subscribe', data: settings });
  }

  // «Mark all as read» на большом наборе уходит несколькими сообщениями.
  ack(ids: string[]): void {
    for (let start = 0; start < ids.length; start += MAX_ACK_IDS) {
      this.send({
        event: 'ack',
        data: { ids: ids.slice(start, start + MAX_ACK_IDS) },
      });
    }
  }

  private open(): void {
    const socket = this.createSocket(this.socketUrl());
    this.socket = socket;

    // Обработчики проверяют, что сокет ещё текущий: события старого сокета
    // после disconnect() или переподключения не должны ничего менять.
    socket.onopen = () => {
      if (socket === this.socket) {
        this.retryDelay = FIRST_RETRY_MS;
        this.statusState.set('live');
      }
    };
    socket.onmessage = (event: MessageEvent) => {
      if (socket === this.socket) {
        this.handleMessage(event.data);
      }
    };
    socket.onclose = (event: CloseEvent) => {
      if (socket === this.socket) {
        this.socket = null;
        this.handleClose(event.code);
      }
    };
  }

  // 4401 — сессии нет: на /login, как при 401 в interceptor. Иначе, если
  // соединение ещё нужно, — переподключение с растущей задержкой.
  private handleClose(code: number): void {
    if (code === UNAUTHORIZED_CLOSE_CODE) {
      this.disconnect();
      this.auth.clear();
      void this.router.navigateByUrl('/login');
      return;
    }
    if (!this.active) {
      return;
    }

    this.statusState.set('reconnecting');
    const delay = this.retryDelay;
    this.retryDelay = Math.min(delay * 2, MAX_RETRY_MS);
    this.retryTimer = setTimeout(() => this.open(), delay);
  }

  // Сообщения сервера (spec 8.4). Непонятные сообщения пропускаются.
  private handleMessage(data: unknown): void {
    const message = parseServerMessage(data);
    if (message?.event === 'notifications') {
      this.notificationsState.set(message.data.items);
      this.batchesSubject.next(message.data);
    } else if (message?.event === 'subscribed') {
      this.settingsState.set(message.data);
    }
  }

  // Сообщения уходят, только пока соединение открыто: панель ждёт ответ
  // сервера и сама набор не меняет.
  private send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  // Адрес той же страницы: при разработке /ws проксирует dev-сервер.
  private socketUrl(): string {
    const { protocol, host } = this.document.location;

    return `${protocol === 'https:' ? 'wss:' : 'ws:'}//${host}/ws`;
  }
}

function parseServerMessage(data: unknown): ServerMessage | null {
  if (typeof data !== 'string') {
    return null;
  }

  try {
    const message: unknown = JSON.parse(data);

    return typeof message === 'object' &&
      message !== null &&
      'event' in message &&
      'data' in message
      ? (message as ServerMessage)
      : null;
  } catch {
    return null;
  }
}
