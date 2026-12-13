import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ListsStore } from '../../core/lists.store';
import { NotificationsSocket } from '../../core/notifications-socket';
import { NotificationToasts } from '../../features/notifications/notification-toasts';
import { Shell } from './shell';

// Оболочка (spec 9.2): загружает списки при создании, а при уничтожении
// (выход, 401) очищает их и закрывает открытые диалоги, чтобы данные
// пользователя не остались на странице входа.
describe('Shell', () => {
  const store = {
    load: vi.fn<ListsStore['load']>(),
    reset: vi.fn<ListsStore['reset']>(),
  };
  const dialog = { closeAll: vi.fn<MatDialog['closeAll']>() };
  // Уведомления подменены: настоящий сервис открыл бы WebSocket.
  const socket = {
    connect: vi.fn<NotificationsSocket['connect']>(),
    disconnect: vi.fn<NotificationsSocket['disconnect']>(),
  };
  const toasts = {
    start: vi.fn<NotificationToasts['start']>(),
    stop: vi.fn<NotificationToasts['stop']>(),
  };

  beforeEach(() => {
    store.load.mockReset();
    store.load.mockResolvedValue();
    store.reset.mockReset();
    dialog.closeAll.mockReset();
    socket.connect.mockReset();
    socket.disconnect.mockReset();
    toasts.start.mockReset();
    toasts.stop.mockReset();

    TestBed.configureTestingModule({
      imports: [Shell],
      providers: [
        { provide: ListsStore, useValue: store },
        { provide: MatDialog, useValue: dialog },
        { provide: NotificationsSocket, useValue: socket },
        { provide: NotificationToasts, useValue: toasts },
      ],
    });
    TestBed.overrideComponent(Shell, {
      set: { template: '', imports: [] },
    });
  });

  it('loads the lists when created', () => {
    TestBed.createComponent(Shell);

    expect(store.load).toHaveBeenCalledOnce();
    expect(store.reset).not.toHaveBeenCalled();
  });

  it('resets the lists and closes dialogs when destroyed', () => {
    const fixture = TestBed.createComponent(Shell);

    fixture.destroy();

    expect(store.reset).toHaveBeenCalledOnce();
    expect(dialog.closeAll).toHaveBeenCalledOnce();
  });

  // Уведомления стартуют вместе с оболочкой.
  it('starts the toasts and connects the socket when created', () => {
    TestBed.createComponent(Shell);

    expect(toasts.start).toHaveBeenCalledOnce();
    expect(socket.connect).toHaveBeenCalledOnce();
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  // При выходе соединение закрывается, toast забывают.
  it('disconnects the socket and stops the toasts when destroyed', () => {
    const fixture = TestBed.createComponent(Shell);

    fixture.destroy();

    expect(socket.disconnect).toHaveBeenCalledOnce();
    expect(toasts.stop).toHaveBeenCalledOnce();
  });
});
