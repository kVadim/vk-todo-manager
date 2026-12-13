import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatSlideToggleHarness } from '@angular/material/slide-toggle/testing';
import { provideRouter } from '@angular/router';
import type { NotificationItem, NotificationSettings } from '@vk-todo/shared';
import {
  NotificationsSocket,
  type ConnectionStatus,
} from '../../../core/notifications-socket';
import { NotificationPanel } from './notification-panel';

const OVERDUE: NotificationItem = {
  id: 'overdue:1:2020-01-01',
  type: 'overdue',
  taskId: 1,
  taskTitle: 'Pay rent',
  listId: 7,
  listName: 'Home',
  dueDate: '2020-01-01',
};
const DUE_SOON: NotificationItem = {
  id: 'due_soon:2:2099-01-01',
  type: 'due_soon',
  taskId: 2,
  taskTitle: 'Buy gift',
  listId: 8,
  listName: 'Family',
  dueDate: '2099-01-01',
};
const SETTINGS: NotificationSettings = {
  types: ['overdue', 'due_soon'],
  intervalSec: 60,
};

// Панель уведомлений (spec 9.5, 9.6) с настоящим шаблоном: группы, пустое
// состояние, ack и настройки через subscribe.
describe('NotificationPanel', () => {
  const status = signal<ConnectionStatus>('live');
  const notifications = signal<NotificationItem[]>([]);
  const settings = signal<NotificationSettings | null>(SETTINGS);
  const socket = {
    status,
    notifications,
    settings,
    ack: vi.fn<NotificationsSocket['ack']>(),
    subscribe: vi.fn<NotificationsSocket['subscribe']>(),
  };
  let fixture: ComponentFixture<NotificationPanel>;
  let loader: HarnessLoader;

  async function render(items: NotificationItem[]): Promise<void> {
    notifications.set(items);
    fixture = TestBed.createComponent(NotificationPanel);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  }

  function element(): HTMLElement {
    return fixture.nativeElement;
  }

  function headings(): string[] {
    return Array.from(element().querySelectorAll('h3')).map((heading) =>
      heading.textContent.trim(),
    );
  }

  beforeEach(() => {
    status.set('live');
    settings.set(SETTINGS);
    socket.ack.mockReset();
    socket.subscribe.mockReset();

    TestBed.configureTestingModule({
      imports: [NotificationPanel],
      providers: [
        { provide: NotificationsSocket, useValue: socket },
        provideRouter([{ path: '**', children: [] }]),
      ],
    });
  });

  it('shows Overdue before Due soon', async () => {
    await render([DUE_SOON, OVERDUE]);

    expect(headings()).toEqual(['Overdue', 'Due soon', 'Settings']);
  });

  it('hides a group without notifications', async () => {
    await render([DUE_SOON]);

    expect(headings()).toEqual(['Due soon', 'Settings']);
  });

  it('shows the empty state without Mark all as read', async () => {
    await render([]);

    const markAll = await loader.getAllHarnesses(
      MatButtonHarness.with({ text: 'Mark all as read' }),
    );
    expect(element().textContent).toContain("You're all caught up");
    expect(markAll).toHaveLength(0);
  });

  it('links to the list of the task and emits closed on click', async () => {
    await render([OVERDUE]);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const link = element().querySelector('a');

    link?.click();

    expect(link?.getAttribute('href')).toBe('/lists/7');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('acknowledges one notification with Mark as read', async () => {
    await render([OVERDUE, DUE_SOON]);
    const buttons = await loader.getAllHarnesses(
      MatButtonHarness.with({ text: 'Mark as read' }),
    );

    await buttons[1].click();

    expect(socket.ack).toHaveBeenCalledExactlyOnceWith([DUE_SOON.id]);
  });

  it('acknowledges all notifications with Mark all as read', async () => {
    await render([OVERDUE, DUE_SOON]);
    const button = await loader.getHarness(
      MatButtonHarness.with({ text: 'Mark all as read' }),
    );

    await button.click();

    expect(socket.ack).toHaveBeenCalledExactlyOnceWith([
      OVERDUE.id,
      DUE_SOON.id,
    ]);
  });

  it('subscribes without the type that was switched off', async () => {
    await render([]);
    const toggle = await loader.getHarness(
      MatSlideToggleHarness.with({ label: 'Due soon' }),
    );

    await toggle.uncheck();

    expect(socket.subscribe).toHaveBeenCalledExactlyOnceWith({
      types: ['overdue'],
      intervalSec: 60,
    });
  });

  it('keeps the canonical type order when a type is switched on', async () => {
    settings.set({ types: ['due_soon'], intervalSec: 30 });
    await render([]);
    const toggle = await loader.getHarness(
      MatSlideToggleHarness.with({ label: 'Overdue' }),
    );

    await toggle.check();

    expect(socket.subscribe).toHaveBeenCalledExactlyOnceWith({
      types: ['overdue', 'due_soon'],
      intervalSec: 30,
    });
  });

  it('subscribes with the chosen interval', async () => {
    await render([]);
    const select = await loader.getHarness(MatSelectHarness);

    await select.clickOptions({ text: '5 min' });

    expect(socket.subscribe).toHaveBeenCalledExactlyOnceWith({
      types: ['overdue', 'due_soon'],
      intervalSec: 300,
    });
  });

  it('disables the settings while the connection is not live', async () => {
    status.set('reconnecting');
    await render([]);
    const toggles = await loader.getAllHarnesses(MatSlideToggleHarness);
    const select = await loader.getHarness(MatSelectHarness);

    expect(fixture.componentInstance.canChangeSettings()).toBe(false);
    expect(await toggles[0].isDisabled()).toBe(true);
    expect(await toggles[1].isDisabled()).toBe(true);
    expect(await select.isDisabled()).toBe(true);
  });

  it('disables the settings until the server sends them', async () => {
    settings.set(null);
    await render([]);
    const toggles = await loader.getAllHarnesses(MatSlideToggleHarness);

    expect(fixture.componentInstance.canChangeSettings()).toBe(false);
    expect(await toggles[0].isDisabled()).toBe(true);
  });
});
