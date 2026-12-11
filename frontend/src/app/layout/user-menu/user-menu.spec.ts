import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AuthUser } from '@vk-todo/shared';
import { AuthService } from '../../core/auth.service';
import { UserMenu } from './user-menu';

const USER: AuthUser = {
  id: 1,
  provider: 'github',
  email: null,
  displayName: 'Test User',
  avatarUrl: 'https://example.com/a.png',
};

// Меню пользователя (spec 9.2): запасной вариант аватара и выход.
describe('UserMenu', () => {
  const currentUser = signal<AuthUser | null>(USER);
  const auth = {
    user: currentUser,
    logout: vi.fn<AuthService['logout']>(),
  };

  function setup(): UserMenu {
    TestBed.configureTestingModule({
      imports: [UserMenu],
      providers: [{ provide: AuthService, useValue: auth }],
    });
    TestBed.overrideComponent(UserMenu, {
      set: { template: '', imports: [] },
    });

    return TestBed.createComponent(UserMenu).componentInstance;
  }

  beforeEach(() => {
    currentUser.set(USER);
    auth.logout.mockReset();
    auth.logout.mockResolvedValue();
  });

  it('uses the avatar url until the image fails to load', () => {
    const menu = setup();
    expect(menu.avatarUrl()).toBe('https://example.com/a.png');

    menu.onAvatarError();

    expect(menu.avatarUrl()).toBeNull();
  });

  it('has no avatar url when the user has no avatar', () => {
    currentUser.set({ ...USER, avatarUrl: null });

    expect(setup().avatarUrl()).toBeNull();
  });

  it('delegates logout to AuthService', () => {
    setup().logout();

    expect(auth.logout).toHaveBeenCalledOnce();
  });
});
