import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import nock from 'nock';
import request from 'supertest';
import { createTestApp } from './helpers/app.js';
import { createSession } from './helpers/session.js';

const UNAUTHORIZED = {
  statusCode: 401,
  error: 'UNAUTHORIZED',
  message: 'Authentication required',
};

// Сессия: GET /me, атрибуты cookie, выход и отсутствие тестового входа
// при AUTH_TEST_LOGIN=false (spec 6, 7.1).
describe('Session (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;

  beforeAll(async () => {
    nock.disableNetConnect();
    nock.enableNetConnect(/^(127\.0\.0\.1|localhost)(:\d+)?$/);
    app = await createTestApp();
    jwt = app.get(JwtService, { strict: false });
  });

  afterAll(async () => {
    await app.close();
    nock.cleanAll();
    nock.enableNetConnect();
  });

  afterEach(() => {
    nock.cleanAll();
  });

  const me = (cookie?: string): request.Test => {
    const req = request(app.getHttpServer()).get('/api/auth/me');

    return cookie ? req.set('Cookie', cookie) : req;
  };

  describe('GET /api/auth/me', () => {
    it('returns the current user for a valid session', async () => {
      const providerUserId = randomUUID();
      const { user, cookie } = await createSession(app, {
        provider: 'github',
        providerUserId,
        email: `${providerUserId}@example.com`,
        displayName: 'Session User',
      });

      const response = await me(cookie);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: user.id,
        provider: 'github',
        email: `${providerUserId}@example.com`,
        displayName: 'Session User',
        avatarUrl: null,
      });
    });

    it('returns 401 in the API error format without a cookie', async () => {
      const response = await me();

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });

    it('returns 401 for a malformed token', async () => {
      const response = await me('todo_session=not-a-jwt');

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });

    it('returns 401 for a token signed with another secret', async () => {
      const { user } = await createSession(app);
      const token = await jwt.signAsync(
        { sub: user.id },
        { secret: 'another-secret-another-secret-0123456789', expiresIn: 3600 },
      );

      const response = await me(`todo_session=${token}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });

    it('returns 401 for an expired token', async () => {
      const { user } = await createSession(app);
      const past = Math.floor(Date.now() / 1000) - 60;
      const token = await jwt.signAsync({
        sub: user.id,
        iat: past - 60,
        exp: past,
      });

      const response = await me(`todo_session=${token}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });

    it.each([
      ['a string sub', { sub: '1' }],
      ['a zero sub', { sub: 0 }],
      ['a negative sub', { sub: -1 }],
      ['a fractional sub', { sub: 1.5 }],
      ['no sub', { foo: 'bar' }],
    ])(
      'returns 401 for a validly signed token with %s',
      async (_name, payload) => {
        const token = await jwt.signAsync(payload, { expiresIn: 3600 });

        const response = await me(`todo_session=${token}`);

        expect(response.status).toBe(401);
        expect(response.body).toEqual(UNAUTHORIZED);
      },
    );

    it('returns 401 for a valid token of a user that does not exist', async () => {
      const token = await jwt.signAsync(
        { sub: 2_000_000_000 },
        { expiresIn: 3600 },
      );

      const response = await me(`todo_session=${token}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });

    it('returns 401 for a token issued before the user was created', async () => {
      // Cookie из прошлой базы: тот же id теперь у другого пользователя.
      const { user } = await createSession(app);
      const createdAt = Math.floor(user.createdAt.getTime() / 1000);
      const token = await jwt.signAsync({
        sub: user.id,
        iat: createdAt - 60,
        exp: createdAt + 3600,
      });

      const response = await me(`todo_session=${token}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });

    it('does not accept an OAuth state token as a session', async () => {
      // JWT состояния подписан тем же секретом, но в нём нет sub.
      const token = await jwt.signAsync(
        { provider: 'github', state: 'abc' },
        { expiresIn: 600 },
      );

      const response = await me(`todo_session=${token}`);

      expect(response.status).toBe(401);
    });
  });

  describe('session cookie', () => {
    it('is HttpOnly, SameSite=Lax, Path=/, valid for 7 days and not Secure outside production', async () => {
      // Cookie ставит настоящий callback; GitHub подменён nock.
      const id = Math.floor(Math.random() * 1_000_000_000) + 1;
      const start = await request(app.getHttpServer()).get('/api/auth/github');
      const state = new URL(start.headers.location!).searchParams.get('state');
      const stateCookie = (
        start.headers['set-cookie'] as unknown as string[]
      )[0]!.split(';')[0]!;
      nock('https://github.com')
        .post('/login/oauth/access_token')
        .reply(200, { access_token: 'gh-token', token_type: 'bearer' });
      nock('https://api.github.com')
        .get('/user')
        .reply(200, { id, login: `u-${id}`, name: null, avatar_url: null })
        .get('/user/emails')
        .reply(200, [
          { email: `u-${id}@example.com`, primary: true, verified: true },
        ]);

      const response = await request(app.getHttpServer())
        .get(`/api/auth/github/callback?code=c&state=${state}`)
        .set('Cookie', stateCookie);

      const cookies = response.headers['set-cookie'] as unknown as string[];
      const session = cookies.find((line) => line.startsWith('todo_session='))!;
      expect(session).toBeDefined();
      expect(session).toMatch(/HttpOnly/i);
      expect(session).toMatch(/SameSite=Lax/i);
      expect(session).toMatch(/Path=\/(;|$)/);
      expect(session).toContain(`Max-Age=${7 * 24 * 60 * 60}`);
      expect(session).not.toMatch(/Secure/i);

      const token = session.split(';')[0]!.split('=')[1]!;
      const payload = await jwt.verifyAsync<{ sub: number }>(token);
      expect(Number.isInteger(payload.sub)).toBe(true);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('returns 204 and clears the session cookie', async () => {
      const { cookie } = await createSession(app);

      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', cookie);

      expect(response.status).toBe(204);
      const cleared = (
        response.headers['set-cookie'] as unknown as string[]
      ).find((line) => line.startsWith('todo_session='))!;
      expect(cleared).toMatch(/^todo_session=;/);
      expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect(cleared).toMatch(/Path=\/(;|$)/);
      expect(cleared).toMatch(/HttpOnly/i);
    });

    it('returns 401 without a session', async () => {
      const response = await request(app.getHttpServer()).post(
        '/api/auth/logout',
      );

      expect(response.status).toBe(401);
      expect(response.body).toEqual(UNAUTHORIZED);
    });

    // Проверка Origin у изменяющих запросов (spec 7.1): свой адрес
    // проходит, чужой — 403, даже с действующей cookie.
    it('accepts a request from the frontend origin', async () => {
      const { cookie } = await createSession(app);

      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .set('Origin', 'http://localhost:4200');

      expect(response.status).toBe(204);
    });

    it('rejects a request from another origin with 403', async () => {
      const { cookie } = await createSession(app);

      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', cookie)
        .set('Origin', 'http://localhost:5173');

      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        statusCode: 403,
        error: 'FORBIDDEN',
        message: 'Cross-origin request rejected',
      });
      expect(response.headers['set-cookie']).toBeUndefined();
    });
  });

  describe('POST /api/auth/test-login with AUTH_TEST_LOGIN=false', () => {
    it('does not exist: returns 404 in the API error format', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/test-login')
        .send({
          provider: 'github',
          providerUserId: randomUUID(),
          displayName: 'Nobody',
        });

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('NOT_FOUND');
      expect(response.headers['set-cookie']).toBeUndefined();
    });
  });
});
