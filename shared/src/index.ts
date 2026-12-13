export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiError {
  statusCode: number;
  error: ApiErrorCode | (string & {});
  message: string;
  details?: ApiErrorDetail[];
}

export type AuthProvider = 'google' | 'github';

export interface AuthUser {
  id: number;
  provider: AuthProvider;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
}

export interface TaskList {
  id: number;
  name: string;
  taskCount: number;
  openTaskCount: number;
}

export interface ListNameRequest {
  name: string;
}

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Task {
  id: number;
  listId: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskRequest {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

export interface UpdateTaskRequest {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

export type DueFilter = 'overdue' | 'today' | 'week' | 'all';

export interface TaskQuery {
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  due?: DueFilter;
}

export type NotificationType = 'overdue' | 'due_soon';

export type NotificationInterval = 30 | 60 | 300;

export type NotificationsReason = 'connect' | 'interval' | 'subscribe' | 'ack';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  taskId: number;
  taskTitle: string;
  listId: number;
  listName: string;
  dueDate: string;
}

export interface NotificationSettings {
  types: NotificationType[];
  intervalSec: NotificationInterval;
}

export type WsErrorCode = 'INVALID_MESSAGE' | 'INTERNAL_ERROR';

export type ServerMessage =
  | {
      event: 'notifications';
      data: { reason: NotificationsReason; items: NotificationItem[] };
    }
  | { event: 'subscribed'; data: NotificationSettings }
  | { event: 'error'; data: { code: WsErrorCode; message: string } };

export type ClientMessage =
  | { event: 'subscribe'; data: NotificationSettings }
  | { event: 'ack'; data: { ids: string[] } };
