import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LoginPage } from './login-page';

// Шаблон страницы входа (spec 6, 9.1): ссылки на провайдеров и сообщение
// об ошибке только при ?error=oauth_failed.
describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginPage],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginPage);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  function linkByText(text: string): HTMLAnchorElement | undefined {
    return Array.from(element.querySelectorAll('a')).find((link) =>
      link.textContent.includes(text),
    );
  }

  it('links the buttons to the backend OAuth endpoints', () => {
    expect(linkByText('Continue with Google')?.getAttribute('href')).toBe(
      '/api/auth/google',
    );
    expect(linkByText('Continue with GitHub')?.getAttribute('href')).toBe(
      '/api/auth/github',
    );
  });

  it('shows the alert only for the oauth_failed error', async () => {
    expect(element.querySelector('[role="alert"]')).toBeNull();

    fixture.componentRef.setInput('error', 'other');
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')).toBeNull();

    fixture.componentRef.setInput('error', 'oauth_failed');
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Sign-in failed',
    );
  });
});
