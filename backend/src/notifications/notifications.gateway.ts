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

export const UNAUTHORIZED_CLOSE_CODE = 4401;
const INTERNAL_ERROR_CLOSE_CODE = 1011;
export const POLICY_VIOLATION_CLOSE_CODE = 1008;
const MAX_MESSAGE_BYTES = 16 * 1024;
export const MAX_CONNECTIONS_PER_USER = 10;
export const MAX_PENDING_MESSAGES = 10;
const MAX_BUFFERED_BYTES = 1024 * 1024;

interface Connection {
  client: WebSocket;
  userId: number;
  settings: NotificationSettings;
  timer?: ReturnType<typeof setInterval>;
  lastIds?: string;
  closed: boolean;
  queue: Promise<void>;
  pending: number;
}

@WebSocketGateway({ path: '/ws', maxPayload: MAX_MESSAGE_BYTES })
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(NotificationsGateway.name);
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
      if (client.readyState !== client.OPEN) {
        return;
      }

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

      connection.queue = this.greet(connection);
      await connection.queue;
    } catch (error) {
      this.logger.error(errorText(error));
      client.close(INTERNAL_ERROR_CLOSE_CODE, 'Internal error');
    }
  }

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

  private enqueueTick(connection: Connection): Promise<void> {
    connection.queue = connection.queue.then(() => this.tick(connection));

    return connection.queue;
  }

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
