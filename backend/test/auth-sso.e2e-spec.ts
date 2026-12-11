import { createHash, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import nock from 'nock';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './helpers/app.js';

const LOGIN_ERROR_URL = 'http://localhost:4200/login?error=oauth_failed';
const HOME_URL = 'http://localhost:4200/';

type Provider = 'google' | 'github';

// Cookie из заголовков Set-Cookie: имя -> полная строка.
function setCookies(response: request.Response): Map<string, string> {
  const raw = response.headers['set-cookie'] as unknown as string[] | undefined;
  const result = new Map<string, string>();
  for (const line of raw ?? []) {
    result.set(line.split('=')[0]!, line);
  }

  return result;
}

function cookiePair(line: string): string {
  return line.split(';')[0]!;
}

// Тело запроса к токен-эндпоинту: nock отдаёт строку или объект.
function toParams(body: unknown): URLSearchParams {
  return typeof body === 'string'
    ? new URLSearchParams(body)
    : new URLSearchParams(body as Record<string, string>);
}

// Обязательный тест SSO (spec 10.1): настоящие эндпоинты входа, а Google и
// GitHub подменены nock. Сеть закрыта, разрешён только локальный адрес
// (supertest ходит на 127.0.0.1).
describe('SSO sign-in (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    nock.disableNetConnect();
    nock.enableNetConnect(/^(127\.0\.0\.1|localhost)(:\d+)?$/);
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
    nock.cleanAll();
    nock.enableNetConnect();
  });

  afterEach(() => {
    // Каждый перехватчик должен быть либо использован, либо явно снят.
    nock.cleanAll();
  });

  // Начало входа: возвращает адрес редиректа и cookie состояния.
  async function start(provider: Provider): Promise<{
    location: URL;
    stateCookie: string;
    setCookie: string;
  }> {
    const response = await request(app.getHttpServer()).get(
      `/api/auth/${provider}`,
    );
    expect(response.status).toBe(302);
    const setCookie = setCookies(response).get(`todo_oauth_${provider}`)!;
    expect(setCookie).toBeDefined();

    return {
      location: new URL(response.headers.location!),
      stateCookie: cookiePair(setCookie),
      setCookie,
    };
  }

  function callback(
    provider: Provider,
    query: string,
    cookie?: string,
  ): request.Test {
    const req = request(app.getHttpServer()).get(
      `/api/auth/${provider}/callback?${query}`,
    );

    return cookie ? req.set('Cookie', cookie) : req;
  }

  // Подмена Google: обмен кода и userinfo. Параметры токен-запроса попадают
  // в captured.
  function mockGoogle(
    sub: string,
    profile: Record<string, unknown> = {},
  ): { captured: URLSearchParams[]; scopes: nock.Scope[] } {
    const captured: URLSearchParams[] = [];
    const token = nock('https://www.googleapis.com')
      .post('/oauth2/v4/token', (body: unknown) => {
        captured.push(toParams(body));
        return true;
      })
      .reply(200, {
        access_token: 'google-access-token',
        token_type: 'Bearer',
        expires_in: 3600,
      });
    const userinfo = nock('https://www.googleapis.com')
      // Библиотека oauth передаёт токен в query (access_token).
      .get('/oauth2/v3/userinfo')
      .query({ access_token: 'google-access-token' })
      .reply(200, {
        sub,
        name: 'Grace Hopper',
        email: `${sub}@example.com`,
        email_verified: true,
        picture: 'https://example.com/g.png',
        ...profile,
      });

    return { captured, scopes: [token, userinfo] };
  }

  function mockGithub(
    id: number,
    options: {
      profile?: Record<string, unknown>;
      emails?: Record<string, unknown>[];
    } = {},
  ): nock.Scope[] {
    const token = nock('https://github.com')
      .post('/login/oauth/access_token')
      .reply(200, {
        access_token: 'github-access-token',
        token_type: 'bearer',
      });
    const api = nock('https://api.github.com', {
      reqheaders: { authorization: /github-access-token/ },
    })
      .get('/user')
      .reply(200, {
        id,
        login: `octo-${id}`,
        name: 'Octo Cat',
        avatar_url: 'https://example.com/o.png',
        email: null,
        ...options.profile,
      })
      .get('/user/emails')
      .reply(
        200,
        options.emails ?? [
          {
            email: `unverified-${id}@example.com`,
            primary: false,
            verified: false,
          },
          { email: `primary-${id}@example.com`, primary: true, verified: true },
        ],
      );

    return [token, api];
  }

  async function findUser(provider: Provider, providerUserId: string) {
    return prisma.user.findMany({ where: { provider, providerUserId } });
  }

  describe('Google', () => {
    it('redirects to Google with state and PKCE and sets the state cookie', async () => {
      const { location, setCookie } = await start('google');

      expect(location.origin + location.pathname).toBe(
        'https://accounts.google.com/o/oauth2/v2/auth',
      );
      expect(location.searchParams.get('state')).toBeTruthy();
      expect(location.searchParams.get('code_challenge')).toBeTruthy();
      expect(location.searchParams.get('code_challenge_method')).toBe('S256');
      expect(location.searchParams.get('scope')).toBe('openid email profile');
      expect(location.searchParams.get('client_id')).toBe(
        'e2e-google-client-id',
      );
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/SameSite=Lax/i);
      expect(setCookie).toMatch(/Path=\/api\/auth/);
      expect(setCookie).toMatch(/Max-Age=600/);
      expect(setCookie).not.toMatch(/Secure/i);
    });

    it('signs in through the callback, creates the user and opens a session', async () => {
      const sub = randomUUID();
      const { location, stateCookie } = await start('google');
      const mock = mockGoogle(sub);

      const response = await callback(
        'google',
        `code=auth-code&state=${location.searchParams.get('state')}`,
        stateCookie,
      );

      expect(response.status).toBe(302);
      expect(response.headers.location).toBe(HOME_URL);
      mock.scopes.forEach((scope) => expect(scope.isDone()).toBe(true));

      // PKCE: verifier из обмена кода соответствует challenge из редиректа.
      expect(mock.captured).toHaveLength(1);
      const params = mock.captured[0]!;
      expect(params.get('code')).toBe('auth-code');
      expect(params.get('grant_type')).toBe('authorization_code');
      expect(params.get('client_id')).toBe('e2e-google-client-id');
      const verifier = params.get('code_verifier')!;
      expect(verifier).toBeTruthy();
      expect(createHash('sha256').update(verifier).digest('base64url')).toBe(
        location.searchParams.get('code_challenge'),
      );

      const cookies = setCookies(response);
      const session = cookies.get('todo_session')!;
      expect(session).toMatch(/HttpOnly/i);
      // Cookie состояния удалена.
      expect(cookies.get('todo_oauth_google')).toMatch(
        /todo_oauth_google=;|Expires=Thu, 01 Jan 1970/,
      );

      const users = await findUser('google', sub);
      expect(users).toHaveLength(1);

      const me = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', cookiePair(session));
      expect(me.status).toBe(200);
      expect(me.body).toEqual({
        id: users[0]!.id,
        provider: 'google',
        email: `${sub}@example.com`,
        displayName: 'Grace Hopper',
        avatarUrl: 'https://example.com/g.png',
      });
    });

    it('does not create a second user on repeated sign-in and updates the profile', async () => {
      const sub = randomUUID();

      for (const name of ['First Name', 'Second Name']) {
        const { location, stateCookie } = await start('google');
        mockGoogle(sub, { name });
        const response = await callback(
          'google',
          `code=c&state=${location.searchParams.get('state')}`,
          stateCookie,
        );
        expect(response.headers.location).toBe(HOME_URL);
      }

      const users = await findUser('google', sub);
      expect(users).toHaveLength(1);
      expect(users[0]!.displayName).toBe('Second Name');
    });

    it('redirects to the login error page without a state cookie and skips the token call', async () => {
      const { location } = await start('google');
      const mock = mockGoogle(randomUUID());

      const response = await callback(
        'google',
        `code=c&state=${location.searchParams.get('state')}`,
      );

      expect(response.status).toBe(302);
      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(setCookies(response).has('todo_session')).toBe(false);
      expect(mock.captured).toHaveLength(0);
      expect(mock.scopes.some((scope) => scope.isDone())).toBe(false);
    });

    it('rejects a callback whose state differs from the cookie', async () => {
      const sub = randomUUID();
      const { stateCookie } = await start('google');
      const mock = mockGoogle(sub);

      const response = await callback(
        'google',
        'code=c&state=forged-state',
        stateCookie,
      );

      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(setCookies(response).has('todo_session')).toBe(false);
      expect(mock.captured).toHaveLength(0);
      expect(await findUser('google', sub)).toHaveLength(0);
    });

    it('rejects a forged state cookie', async () => {
      const sub = randomUUID();
      const mock = mockGoogle(sub);

      const response = await callback(
        'google',
        'code=c&state=abc',
        'todo_oauth_google=not-a-jwt',
      );

      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(mock.captured).toHaveLength(0);
      expect(await findUser('google', sub)).toHaveLength(0);
    });

    it('redirects to the login error page when the user denies access', async () => {
      const { location, stateCookie } = await start('google');

      const response = await callback(
        'google',
        `error=access_denied&state=${location.searchParams.get('state')}`,
        stateCookie,
      );

      expect(response.status).toBe(302);
      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(setCookies(response).has('todo_session')).toBe(false);
      // Cookie состояния одноразовая и при отказе тоже удаляется.
      expect(setCookies(response).get('todo_oauth_google')).toMatch(
        /^todo_oauth_google=;.*Expires=Thu, 01 Jan 1970/,
      );
    });

    it('redirects to the login error page when the code exchange fails', async () => {
      const sub = randomUUID();
      const { location, stateCookie } = await start('google');
      const token = nock('https://www.googleapis.com')
        .post('/oauth2/v4/token')
        .reply(400, { error: 'invalid_grant' });

      const response = await callback(
        'google',
        `code=bad&state=${location.searchParams.get('state')}`,
        stateCookie,
      );

      expect(token.isDone()).toBe(true);
      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(setCookies(response).has('todo_session')).toBe(false);
      expect(await findUser('google', sub)).toHaveLength(0);
    });

    it('redirects to the login error page when the profile request fails', async () => {
      const { location, stateCookie } = await start('google');
      const token = nock('https://www.googleapis.com')
        .post('/oauth2/v4/token')
        .reply(200, {
          access_token: 'google-access-token',
          token_type: 'Bearer',
        });
      const userinfo = nock('https://www.googleapis.com')
        .get('/oauth2/v3/userinfo')
        .query(true)
        .reply(500, {});

      const response = await callback(
        'google',
        `code=c&state=${location.searchParams.get('state')}`,
        stateCookie,
      );

      expect(token.isDone()).toBe(true);
      expect(userinfo.isDone()).toBe(true);
      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(setCookies(response).has('todo_session')).toBe(false);
    });
  });

  describe('GitHub', () => {
    it('redirects to GitHub with state and sets the state cookie', async () => {
      const { location, setCookie } = await start('github');

      expect(location.origin + location.pathname).toBe(
        'https://github.com/login/oauth/authorize',
      );
      expect(location.searchParams.get('state')).toBeTruthy();
      expect(location.searchParams.get('scope')).toBe('read:user,user:email');
      expect(location.searchParams.get('client_id')).toBe(
        'e2e-github-client-id',
      );
      expect(location.searchParams.has('code_challenge')).toBe(false);
      expect(setCookie).toMatch(/HttpOnly/i);
      expect(setCookie).toMatch(/SameSite=Lax/i);
      expect(setCookie).toMatch(/Path=\/api\/auth/);
      expect(setCookie).toMatch(/Max-Age=600/);
    });

    it('signs in through the callback and takes the primary verified email', async () => {
      const id = Math.floor(Math.random() * 1_000_000_000) + 1;
      const { location, stateCookie } = await start('github');
      const scopes = mockGithub(id);

      const response = await callback(
        'github',
        `code=c&state=${location.searchParams.get('state')}`,
        stateCookie,
      );

      expect(response.status).toBe(302);
      expect(response.headers.location).toBe(HOME_URL);
      scopes.forEach((scope) => expect(scope.isDone()).toBe(true));

      const cookies = setCookies(response);
      const session = cookies.get('todo_session')!;
      expect(session).toBeDefined();
      expect(cookies.get('todo_oauth_github')).toMatch(
        /todo_oauth_github=;|Expires=Thu, 01 Jan 1970/,
      );

      const users = await findUser('github', String(id));
      expect(users).toHaveLength(1);

      const me = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', cookiePair(session));
      expect(me.body).toEqual({
        id: users[0]!.id,
        provider: 'github',
        email: `primary-${id}@example.com`,
        displayName: 'Octo Cat',
        avatarUrl: 'https://example.com/o.png',
      });
    });

    it('does not create a second user on repeated sign-in and updates the profile', async () => {
      const id = Math.floor(Math.random() * 1_000_000_000) + 1;

      for (const name of ['Old Name', 'New Name']) {
        const { location, stateCookie } = await start('github');
        mockGithub(id, { profile: { name } });
        const response = await callback(
          'github',
          `code=c&state=${location.searchParams.get('state')}`,
          stateCookie,
        );
        expect(response.headers.location).toBe(HOME_URL);
      }

      const users = await findUser('github', String(id));
      expect(users).toHaveLength(1);
      expect(users[0]!.displayName).toBe('New Name');
    });

    it('stores a null email when there is no verified primary address', async () => {
      const id = Math.floor(Math.random() * 1_000_000_000) + 1;
      const { location, stateCookie } = await start('github');
      // Список не пустой (иначе passport-github2 завершает вход ошибкой),
      // но основной адрес не подтверждён.
      mockGithub(id, {
        emails: [
          { email: `u-${id}@example.com`, primary: true, verified: false },
          { email: `v-${id}@example.com`, primary: false, verified: true },
        ],
      });

      const response = await callback(
        'github',
        `code=c&state=${location.searchParams.get('state')}`,
        stateCookie,
      );
      expect(response.headers.location).toBe(HOME_URL);

      const session = setCookies(response).get('todo_session')!;
      const me = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Cookie', cookiePair(session));
      expect(me.status).toBe(200);
      expect(me.body.email).toBeNull();
    });

    it('falls back to the login when the profile has no name', async () => {
      const id = Math.floor(Math.random() * 1_000_000_000) + 1;
      const { location, stateCookie } = await start('github');
      mockGithub(id, { profile: { name: null } });

      await callback(
        'github',
        `code=c&state=${location.searchParams.get('state')}`,
        stateCookie,
      );

      const users = await findUser('github', String(id));
      expect(users[0]!.displayName).toBe(`octo-${id}`);
    });

    it('redirects to the login error page without a state cookie and skips the token call', async () => {
      const id = Math.floor(Math.random() * 1_000_000_000) + 1;
      const { location } = await start('github');
      const scopes = mockGithub(id);

      const response = await callback(
        'github',
        `code=c&state=${location.searchParams.get('state')}`,
      );

      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(setCookies(response).has('todo_session')).toBe(false);
      expect(scopes.some((scope) => scope.isDone())).toBe(false);
      expect(await findUser('github', String(id))).toHaveLength(0);
    });

    it('rejects a callback whose state differs from the cookie', async () => {
      const id = Math.floor(Math.random() * 1_000_000_000) + 1;
      const { stateCookie } = await start('github');
      const scopes = mockGithub(id);

      const response = await callback(
        'github',
        'code=c&state=forged-state',
        stateCookie,
      );

      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(scopes.some((scope) => scope.isDone())).toBe(false);
      expect(await findUser('github', String(id))).toHaveLength(0);
    });

    it('rejects a state cookie issued for another provider', async () => {
      const id = Math.floor(Math.random() * 1_000_000_000) + 1;
      // Cookie Google подставлена под именем GitHub: провайдер в JWT не тот.
      const google = await start('google');
      const googleToken = google.stateCookie.split('=')[1]!;
      const scopes = mockGithub(id);

      const response = await callback(
        'github',
        `code=c&state=${google.location.searchParams.get('state')}`,
        `todo_oauth_github=${googleToken}`,
      );

      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(scopes.some((scope) => scope.isDone())).toBe(false);
    });

    it('redirects to the login error page when the user denies access', async () => {
      const { location, stateCookie } = await start('github');

      const response = await callback(
        'github',
        `error=access_denied&state=${location.searchParams.get('state')}`,
        stateCookie,
      );

      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(setCookies(response).has('todo_session')).toBe(false);
      expect(setCookies(response).get('todo_oauth_github')).toMatch(
        /^todo_oauth_github=;.*Expires=Thu, 01 Jan 1970/,
      );
    });

    it('redirects to the login error page when the code exchange fails', async () => {
      const { location, stateCookie } = await start('github');
      // GitHub отвечает 200 с ошибкой в теле.
      const token = nock('https://github.com')
        .post('/login/oauth/access_token')
        .reply(200, { error: 'bad_verification_code' });

      const response = await callback(
        'github',
        `code=bad&state=${location.searchParams.get('state')}`,
        stateCookie,
      );

      expect(token.isDone()).toBe(true);
      expect(response.headers.location).toBe(LOGIN_ERROR_URL);
      expect(setCookies(response).has('todo_session')).toBe(false);
    });
  });
});
