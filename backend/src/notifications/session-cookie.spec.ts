import type { IncomingMessage } from 'node:http';
import { sessionCookieOf } from './session-cookie.js';

function requestWith(cookie?: string): IncomingMessage {
  return { headers: cookie === undefined ? {} : { cookie } } as IncomingMessage;
}

// Разбор заголовка Cookie при подключении WebSocket (spec 8.1).
describe('sessionCookieOf', () => {
  it('returns the session cookie among several cookies', () => {
    expect(sessionCookieOf(requestWith('a=1; todo_session=token; b=2'))).toBe(
      'token',
    );
  });

  it('returns undefined when the header or the cookie is missing', () => {
    expect(sessionCookieOf(requestWith())).toBeUndefined();
    expect(sessionCookieOf(requestWith('a=1; b=2'))).toBeUndefined();
    expect(sessionCookieOf(requestWith('todo_session'))).toBeUndefined();
  });

  it('decodes percent-encoded values', () => {
    expect(sessionCookieOf(requestWith('todo_session=a%20b'))).toBe('a b');
  });

  // Битая последовательность %: не бросаем, а считаем cookie отсутствующей.
  it('returns undefined for malformed percent-encoding', () => {
    expect(
      sessionCookieOf(requestWith('todo_session=%E0%A4%A')),
    ).toBeUndefined();
  });
});
