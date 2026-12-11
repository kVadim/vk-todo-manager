import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

// Флаг читается ConditionalModule сразу после импорта AppModule, поэтому его
// нужно выставить до импорта; vi.hoisted() выполняется раньше import'ов.
// Файл в отдельном воркере, на другие тесты это не влияет.
vi.hoisted(() => {
  process.env.AUTH_TEST_LOGIN = 'true';
});

const { createTestApp } = await import('./helpers/app.js');

// Тестовый вход при AUTH_TEST_LOGIN=true (spec 6): пользователь и cookie без
// Google и GitHub.
describe('Test login enabled (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const login = (body: unknown): request.Test =>
    request(app.getHttpServer())
      .post('/api/auth/test-login')
      .send(body as object);

  it('creates the user, sets the session cookie and /me returns the same user', async () => {
    const providerUserId = `test-${randomUUID()}`;

    const response = await login({
      provider: 'google',
      providerUserId,
      displayName: 'Playwright User',
      email: `${providerUserId}@example.com`,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: expect.any(Number),
      provider: 'google',
      email: `${providerUserId}@example.com`,
      displayName: 'Playwright User',
      avatarUrl: null,
    });

    const cookies = response.headers['set-cookie'] as unknown as string[];
    const session = cookies.find((line) => line.startsWith('todo_session='))!;
    expect(session).toMatch(/HttpOnly/i);

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', session.split(';')[0]!);
    expect(me.status).toBe(200);
    expect(me.body).toEqual(response.body);
  });

  it('stores a null email when none is given and reuses the user on repeat', async () => {
    const providerUserId = `test-${randomUUID()}`;
    const body = { provider: 'github', providerUserId, displayName: 'Same' };

    const first = await login(body);
    const second = await login({ ...body, displayName: 'Renamed' });

    expect(first.body.email).toBeNull();
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.displayName).toBe('Renamed');
  });

  it('returns 400 VALIDATION_ERROR for an extra field', async () => {
    const response = await login({
      provider: 'github',
      providerUserId: `test-${randomUUID()}`,
      displayName: 'X',
      isAdmin: true,
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('VALIDATION_ERROR');
  });

  it('returns 400 VALIDATION_ERROR for an unknown provider', async () => {
    const response = await login({
      provider: 'facebook',
      providerUserId: `test-${randomUUID()}`,
      displayName: 'X',
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('VALIDATION_ERROR');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('refuses a providerUserId without the test- prefix', async () => {
    // Числовой id, как у настоящего пользователя GitHub: войти под ним
    // через тестовый вход нельзя.
    const response = await login({
      provider: 'github',
      providerUserId: '583231',
      displayName: 'X',
    });

    expect(response.status).toBe(400);
    expect(response.body.details).toEqual([
      {
        field: 'providerUserId',
        message: 'providerUserId must start with "test-"',
      },
    ]);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('rejects a cross-origin request with 403', async () => {
    // HTML-форма со стороннего сайта: Origin не совпадает с FRONTEND_URL.
    const response = await login({
      provider: 'github',
      providerUserId: `test-${randomUUID()}`,
      displayName: 'X',
    }).set('Origin', 'http://evil.example');

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      statusCode: 403,
      error: 'FORBIDDEN',
      message: 'Cross-origin request rejected',
    });
    expect(response.headers['set-cookie']).toBeUndefined();
  });
});
