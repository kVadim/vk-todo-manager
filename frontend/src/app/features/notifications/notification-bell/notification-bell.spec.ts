import { OverlayContainer } from '@angular/cdk/overlay';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import type { NotificationItem } from '@vk-todo/shared';
import { NotificationsSocket } from '../../../core/notifications-socket';
import { NotificationPanel } from '../notification-panel/notification-panel';
import { NotificationBell } from './notification-bell';

// Настоящая панель тянет сокет и роутер: колокольчику нужно только её
// присутствие в overlay.
@Component({
  selector: 'app-notification-panel',
  template: '<p>Panel stub</p>',
})
class NotificationPanelStub {
  readonly closed = output<void>();
}

function item(taskId: number): NotificationItem {
  return {
    id: `overdue:${taskId}:2020-01-01`,
    type: 'overdue',
    taskId,
    taskTitle: `Task ${taskId}`,
    listId: 1,
    listName: 'Home',
    dueDate: '2020-01-01',
  };
}

// Колокольчик (spec 9.2, 9.5): счётчик и открытие панели в overlay.
describe('NotificationBell', () => {
  const notifications = signal<NotificationItem[]>([]);
  let fixture: ComponentFixture<NotificationBell>;
  let loader: HarnessLoader;
  let button: MatButtonHarness;

  function panelShown(): boolean {
    return TestBed.inject(OverlayContainer)
      .getContainerElement()
      .textContent.includes('Panel stub');
  }

  beforeEach(async () => {
    notifications.set([]);
    TestBed.configureTestingModule({
      imports: [NotificationBell],
      providers: [
        { provide: NotificationsSocket, useValue: { notifications } },
      ],
    });
    TestBed.overrideComponent(NotificationBell, {
      remove: { imports: [NotificationPanel] },
      add: { imports: [NotificationPanelStub] },
    });
    fixture = TestBed.createComponent(NotificationBell);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
    button = await loader.getHarness(MatButtonHarness);
  });

  it('counts the notifications for the badge', async () => {
    expect(fixture.componentInstance.count()).toBe(0);

    notifications.set([item(1), item(2)]);
    await fixture.whenStable();

    expect(fixture.componentInstance.count()).toBe(2);
    expect((await button.getText()).trim()).toContain('2');
  });

  it('opens the panel when the button is clicked', async () => {
    const host = await button.host();
    expect(await host.getAttribute('aria-expanded')).toBe('false');
    expect(panelShown()).toBe(false);

    await button.click();

    expect(await host.getAttribute('aria-expanded')).toBe('true');
    expect(panelShown()).toBe(true);
  });

  it('closes the panel and focuses the button on close()', async () => {
    await button.click();

    fixture.componentInstance.close();
    await fixture.whenStable();

    expect(await (await button.host()).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(panelShown()).toBe(false);
    expect(await button.isFocused()).toBe(true);
  });

  it('closes the panel on Escape and focuses the button', async () => {
    await button.click();

    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();

    expect(fixture.componentInstance.open()).toBe(false);
    expect(panelShown()).toBe(false);
    expect(await button.isFocused()).toBe(true);
  });
});
