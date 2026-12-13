import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  NotificationsSocket,
  type ConnectionStatus as Status,
} from '../../core/notifications-socket';
import { ConnectionStatus } from './connection-status';

// Индикатор соединения (spec 9.2): подпись и иконка для каждого состояния.
describe('ConnectionStatus', () => {
  const status = signal<Status>('connecting');
  let fixture: ComponentFixture<ConnectionStatus>;

  async function render(value: Status): Promise<HTMLElement> {
    status.set(value);
    fixture = TestBed.createComponent(ConnectionStatus);
    await fixture.whenStable();

    return fixture.nativeElement.querySelector('[role="status"]');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ConnectionStatus],
      providers: [{ provide: NotificationsSocket, useValue: { status } }],
    });
  });

  it.each<[Status, string, string]>([
    ['connecting', 'Connecting…', 'sync'],
    ['live', 'Live', 'wifi'],
    ['reconnecting', 'Reconnecting…', 'wifi_off'],
  ])('shows the label and icon for %s', async (value, label, icon) => {
    const element = await render(value);

    expect(element.textContent).toContain(label);
    expect(element.querySelector('mat-icon')?.textContent.trim()).toBe(icon);
  });

  it('marks only the live status with the modifier class', async () => {
    const live = await render('live');
    expect(live.classList).toContain('connection-status--live');

    status.set('reconnecting');
    await fixture.whenStable();

    expect(live.classList).not.toContain('connection-status--live');
  });
});
