import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { errorInterceptor } from './error.interceptor';
import { inlineValidationErrors, skipErrorHandling } from './http-context';

// Общая обработка ошибок HTTP (spec 9.6): 401 -> /login, остальное -> toast;
// ошибка всегда уходит вызывающему коду.
describe('errorInterceptor', () => {
  const auth = { clear: vi.fn<AuthService['clear']>() };
  const snackBar = { open: vi.fn<MatSnackBar['open']>() };
  let client: HttpClient;
  let http: HttpTestingController;
  const navigateByUrl = vi.fn<Router['navigateByUrl']>();

  beforeEach(() => {
    auth.clear.mockReset();
    snackBar.open.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    navigateByUrl.mockReset();
    navigateByUrl.mockResolvedValue(true);
    TestBed.inject(Router).navigateByUrl = navigateByUrl;
  });

  afterEach(() => http.verify());

  function fail(
    body: string | object | null,
    status: number,
    context?: HttpContext,
  ): HttpErrorResponse[] {
    const errors: HttpErrorResponse[] = [];
    client.get('/api/x', { context }).subscribe({
      error: (error: HttpErrorResponse) => errors.push(error),
    });
    http.expectOne('/api/x').flush(body, { status, statusText: 'Error' });

    return errors;
  }

  it('forgets the user and goes to /login on 401 without a toast', () => {
    const errors = fail(null, 401);

    expect(auth.clear).toHaveBeenCalledOnce();
    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/login');
    expect(snackBar.open).not.toHaveBeenCalled();
    expect(errors[0].status).toBe(401);
  });

  it('shows the message of a spec 7.2 error in a toast', () => {
    const errors = fail(
      { statusCode: 400, error: 'Bad Request', message: 'Title is required' },
      400,
    );

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      'Title is required',
      'Close',
      { duration: 5000 },
    );
    expect(errors[0].status).toBe(400);
  });

  it('shows a generic toast when the body is not a spec 7.2 error', () => {
    fail('oops', 500);

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      'Something went wrong',
      'Close',
      { duration: 5000 },
    );
  });

  it('shows "Cannot reach the server" when status is 0', () => {
    const errors: HttpErrorResponse[] = [];
    client.get('/api/x').subscribe({
      error: (error: HttpErrorResponse) => errors.push(error),
    });
    http.expectOne('/api/x').error(new ProgressEvent('error'));

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      'Cannot reach the server',
      'Close',
      { duration: 5000 },
    );
    expect(errors).toHaveLength(1);
  });

  it('does nothing for requests marked with SKIP_ERROR_HANDLING', () => {
    const errors = fail(null, 401, skipErrorHandling());

    expect(auth.clear).not.toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(snackBar.open).not.toHaveBeenCalled();
    expect(errors[0].status).toBe(401);
  });

  const validationError = {
    statusCode: 400,
    error: 'Bad Request',
    message: 'Validation failed',
    details: [{ field: 'title', message: 'title is too long' }],
  };

  it('shows no toast for a marked request with a 400 with details', () => {
    // Такие ошибки форма показывает у полей.
    const errors = fail(validationError, 400, inlineValidationErrors());

    expect(snackBar.open).not.toHaveBeenCalled();
    expect(errors[0].status).toBe(400);
  });

  it('still goes to /login on 401 for a marked request', () => {
    const errors = fail(null, 401, inlineValidationErrors());

    expect(auth.clear).toHaveBeenCalledOnce();
    expect(navigateByUrl).toHaveBeenCalledExactlyOnceWith('/login');
    expect(snackBar.open).not.toHaveBeenCalled();
    expect(errors[0].status).toBe(401);
  });

  it('shows a toast for a 400 with details without the token', () => {
    fail(validationError, 400);

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      'Validation failed',
      'Close',
      { duration: 5000 },
    );
  });

  it('shows a toast for a marked request with a 400 without details', () => {
    fail(
      { statusCode: 400, error: 'Bad Request', message: 'Bad input' },
      400,
      inlineValidationErrors(),
    );

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      'Bad input',
      'Close',
      { duration: 5000 },
    );
  });

  it('shows a toast for a marked request with another error', () => {
    fail('oops', 500, inlineValidationErrors());

    expect(snackBar.open).toHaveBeenCalledExactlyOnceWith(
      'Something went wrong',
      'Close',
      { duration: 5000 },
    );
  });
});
