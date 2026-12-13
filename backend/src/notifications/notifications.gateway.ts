import type { IncomingMessage } from 'node:http';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  WebSocketGateway,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
} from '@nestjs/websockets';
import type {
  NotificationItem,
  NotificationSettings,
  NotificationsReason,
  ServerMessage,
  WsErrorCode,
} from '@vk-todo/shared';
import type { RawData, WebSocket } from 'ws';
import { SessionService } from '../auth/session.service.js';
import { UsersService } from '../users/users.service.js';
import { settingsOf } from './notification-settings.js';
import { NotificationsService } from './notifications.service.js';
import { sessionCookieOf } from './session-cookie.js';
import { parseClientMessage } from './ws-messages.js';

// Код закрытия, если cookie нет, она недействительна или Origin чужой
// (spec 8.1).
export const UNAUTHORIZED_CLOSE_CODE = 4401;
// Код закрытия при ошибке сервера во время подключения (RFC 6455).
const INTERNAL_ERROR_CLOSE_CODE = 1011;
// Код закрытия при нарушении пределов ниже (RFC 6455, policy violation).
export const POLICY_VIOLATION_CLOSE_CODE = 1008;
// Предел размера сообщения клиента. Сообщения у нас короткие; больше —
// ws закрывает соединение с кодом 1009.
const MAX_MESSAGE_BYTES = 16 * 1024;
// Пределы против перегрузки одним пользователем (замечания M1 и M2
// security-reviewer в F5). Вкладок у человека — единицы; 10 сообщений в
// очереди одного соединения клиент приложения не набирает никогда.
export const MAX_CONNECTIONS_PER_USER = 10;
export const MAX_PENDING_MESSAGES = 10;
// Клиент не читает, а данные копятся в буфере сокета: дальше — обрыв, иначе
// буфер рос бы до нехватки памяти.
const MAX_BUFFERED_BYTES = 1024 * 1024;

// Состояние одного соединения (архитектура 2.5).
interface Connection {
  client: WebSocket;
  userId: number;
  settings: NotificationSettings;
  timer?: ReturnType<typeof setInterval>;
  // Id из последней отправки в это соединение, через перевод строки: тик
  // шлёт набор, только если они изменились (spec 8.3).
  lastIds?: string;
  // Соединение закрылось: таймер не запускать, ничего не слать.
  closed: boolean;
  // Сообщения соединения обрабатываются по очереди: каждое — запросы к
  // SQLite, а better-sqlite3 выполняет их в главном потоке. Без очереди
  // поток сообщений одной вкладки тормозил бы сервер для всех, а ответы
  // приходили бы не по порядку.
  queue: Promise<void>;
  // Сообщений в очереди: больше MAX_PENDING_MESSAGES — закрытие с 1008.
  pending: number;
}

// Уведомления по WebSocket на /ws (spec 8). Сообщения клиента разбираются
// вручную, без @SubscribeMessage: обработчик вешается на сокет только после
// проверки при подключении, поэтому сообщение до проверки обработать
// нельзя, а глобальные guard и filter, рассчитанные на HTTP, сюда не
// вмешиваются. Ошибки не бросаются наружу — исключение в обработчике сокета
// уронило бы процесс; клиент получает событие error (spec 8.4).
@WebSocketGateway({ path: '/ws', maxPayload: MAX_MESSAGE_BYTES })
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(NotificationsGateway.name);
  // userId → открытые соединения (вкладки) пользователя.
  private readonly connections = new Map<number, Set<Connection>>();
  private readonly byClient = new Map<WebSocket, Connection>();
  private readonly allowedOrigin: string;

  constructor(
    private readonly session: SessionService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    config: ConfigService,
  ) {
    this.allowedOrigin = new URL(
      config.getOrThrow<string>('FRONTEND_URL'),
    ).origin;
  }

  // Подключение (spec 8.1, 8.3): Origin, затем cookie той же проверкой, что
  // у HTTP-guard'а; иначе 4401. Соединений у пользователя уже
  // MAX_CONNECTIONS_PER_USER — 1008. После проверки — subscribed с
  // настройками, набор с reason connect (даже пустой) и таймер.
  async handleConnection(
    client: WebSocket,
    request: IncomingMessage,
  ): Promise<void> {
    try {
      const user =
        request.headers.origin === this.allowedOrigin
          ? await this.session.authenticate(sessionCookieOf(request))
          : null;
      if (!user) {
        client.close(UNAUTHORIZED_CLOSE_CODE, 'Unauthorized');
        return;
      }
      // Клиент ушёл, пока шла проверка.
      if (client.readyState !== client.OPEN) {
        return;
      }

      // Проверка и регистрация — без await между ними: два одновременных
      // подключения не проскочат предел вдвоём.
      if (this.connectionsOf(user.id).length >= MAX_CONNECTIONS_PER_USER) {
        client.close(POLICY_VIOLATION_CLOSE_CODE, 'Too many connections');
        return;
      }

      const connection: Connection = {
        client,
        userId: user.id,
        settings: settingsOf(user),
        closed: false,
        queue: Promise.resolve(),
        pending: 0,
      };
      this.register(connection);
      client.on('message', (data: RawData, isBinary: boolean) => {
        this.enqueue(connection, data, isBinary);
      });

      // Первые сообщения — тоже через очередь: ответ на раннее сообщение
      // клиента не обгонит набор connect.
      connection.queue = this.greet(connection);
      await connection.queue;
    } catch (error) {
      this.logger.error(errorText(error));
      client.close(INTERNAL_ERROR_CLOSE_CODE, 'Internal error');
    }
  }

  // Отключение: остановить таймер и забыть соединение.
  handleDisconnect(client: WebSocket): void {
    const connection = this.byClient.get(client);
    if (!connection) {
      return;
    }

    connection.closed = true;
    clearInterval(connection.timer);
    this.byClient.delete(client);

    const userConnections = this.connections.get(connection.userId);
    userConnections?.delete(connection);
    if (userConnections?.size === 0) {
      this.connections.delete(connection.userId);
    }
  }

  // Тик для всех соединений сразу. Тесты могут вызвать его напрямую, не
  // дожидаясь интервала (spec 10.3).
  async tickAll(): Promise<void> {
    await Promise.all(
      [...this.byClient.values()].map((connection) =>
        this.enqueueTick(connection),
      ),
    );
  }

  private register(connection: Connection): void {
    this.byClient.set(connection.client, connection);

    const userConnections = this.connections.get(connection.userId);
    if (userConnections) {
      userConnections.add(connection);
    } else {
      this.connections.set(connection.userId, new Set([connection]));
    }
  }

  // subscribed, набор connect и таймер. Ошибка — закрытие с 1011; очередь
  // при этом не остаётся отклонённой.
  private async greet(connection: Connection): Promise<void> {
    try {
      this.send(connection, { event: 'subscribed', data: connection.settings });
      await this.sendNotifications(connection, 'connect');
      this.startTimer(connection);
    } catch (error) {
      this.logger.error(errorText(error));
      connection.client.close(INTERNAL_ERROR_CLOSE_CODE, 'Internal error');
    }
  }

  // Сообщение — в очередь соединения. Очередь переполнена — закрытие с
  // 1008: так себя ведёт только клиент, который шлёт сообщения потоком.
  private enqueue(
    connection: Connection,
    data: RawData,
    isBinary: boolean,
  ): void {
    if (connection.pending >= MAX_PENDING_MESSAGES) {
      connection.client.close(POLICY_VIOLATION_CLOSE_CODE, 'Too many messages');
      return;
    }

    connection.pending += 1;
    connection.queue = connection.queue
      .then(() => this.handleMessage(connection, data, isBinary))
      .finally(() => {
        connection.pending -= 1;
      });
  }

  // Обработчик сам ловит свои ошибки, поэтому очередь не отклоняется.
  private async handleMessage(
    connection: Connection,
    data: RawData,
    isBinary: boolean,
  ): Promise<void> {
    if (connection.closed) {
      return;
    }

    try {
      const parsed = await parseClientMessage(data, isBinary);
      if (!parsed.ok) {
        this.sendError(connection, 'INVALID_MESSAGE', parsed.error);
        return;
      }

      const { message } = parsed;
      if (message.event === 'subscribe') {
        await this.subscribe(connection.userId, message.data);
      } else {
        await this.ack(connection, message.data.ids);
      }
    } catch (error) {
      this.logger.error(errorText(error));
      this.sendError(connection, 'INTERNAL_ERROR', 'Internal server error');
    }
  }

  // subscribe (spec 8.3): сохранить настройки, во всех соединениях
  // пользователя перезапустить таймер, отправить subscribed и набор.
  private async subscribe(
    userId: number,
    settings: NotificationSettings,
  ): Promise<void> {
    await this.users.updateNotificationSettings(userId, settings);

    await this.forEachConnection(userId, async (connection) => {
      connection.settings = settings;
      this.startTimer(connection);
      this.send(connection, { event: 'subscribed', data: settings });
      await this.sendNotifications(connection, 'subscribe');
    });
  }

  // ack (spec 8.3): сохранить прочтения и отправить набор во все
  // соединения пользователя — счётчик обновится и в других вкладках.
  private async ack(connection: Connection, ids: string[]): Promise<void> {
    await this.notifications.ack(
      connection.userId,
      connection.settings.types,
      ids,
    );

    await this.forEachConnection(connection.userId, (userConnection) =>
      this.sendNotifications(userConnection, 'ack'),
    );
  }

  // Действие для каждого соединения пользователя. Ошибка в одной вкладке
  // не мешает остальным: та получает error, остальные — свой набор.
  private async forEachConnection(
    userId: number,
    action: (connection: Connection) => Promise<void>,
  ): Promise<void> {
    for (const connection of this.connectionsOf(userId)) {
      try {
        await action(connection);
      } catch (error) {
        this.logger.error(errorText(error));
        this.sendError(connection, 'INTERNAL_ERROR', 'Internal server error');
      }
    }
  }

  // Тик — в очередь соединения, как и сообщения: набор по таймеру не
  // вклинится между ответами на сообщения, а сообщение, пришедшее после
  // тика, обработается после него. Тик сам ловит свои ошибки.
  private enqueueTick(connection: Connection): Promise<void> {
    connection.queue = connection.queue.then(() => this.tick(connection));

    return connection.queue;
  }

  // Тик таймера (spec 8.3): набор уходит, только если id изменились с
  // прошлой отправки в это соединение.
  private async tick(connection: Connection): Promise<void> {
    if (connection.closed) {
      return;
    }

    try {
      const items = await this.notifications.findForUser(
        connection.userId,
        connection.settings.types,
      );
      if (idsOf(items) !== connection.lastIds) {
        this.sendItems(connection, 'interval', items);
      }
    } catch (error) {
      this.logger.error(errorText(error));
    }
  }

  private startTimer(connection: Connection): void {
    clearInterval(connection.timer);
    if (connection.closed) {
      return;
    }

    connection.timer = setInterval(() => {
      void this.enqueueTick(connection);
    }, connection.settings.intervalSec * 1000);
  }

  private async sendNotifications(
    connection: Connection,
    reason: NotificationsReason,
  ): Promise<void> {
    const items = await this.notifications.findForUser(
      connection.userId,
      connection.settings.types,
    );
    this.sendItems(connection, reason, items);
  }

  private sendItems(
    connection: Connection,
    reason: NotificationsReason,
    items: NotificationItem[],
  ): void {
    connection.lastIds = idsOf(items);
    this.send(connection, { event: 'notifications', data: { reason, items } });
  }

  private sendError(
    connection: Connection,
    code: WsErrorCode,
    message: string,
  ): void {
    this.send(connection, { event: 'error', data: { code, message } });
  }

  private send(connection: Connection, message: ServerMessage): void {
    const { client } = connection;
    if (connection.closed || client.readyState !== client.OPEN) {
      return;
    }
    // Клиент давно не читает: оборвать, а не копить данные в памяти.
    if (client.bufferedAmount > MAX_BUFFERED_BYTES) {
      client.terminate();
      return;
    }

    client.send(JSON.stringify(message));
  }

  private connectionsOf(userId: number): Connection[] {
    return [...(this.connections.get(userId) ?? [])];
  }
}

function idsOf(items: readonly NotificationItem[]): string {
  return items.map((item) => item.id).join('\n');
}

function errorText(error: unknown): string {
  return error instanceof Error
    ? (error.stack ?? error.message)
    : String(error);
}
