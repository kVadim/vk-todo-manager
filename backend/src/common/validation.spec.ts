import { isDeeperThan } from './validation.js';

const nested = (levels: number): unknown => {
  let value: unknown = 'leaf';
  for (let i = 0; i < levels; i++) {
    value = [value];
  }

  return value;
};

// Глубина тела запроса до преобразования в DTO (защита от переполнения
// стека в class-transformer).
describe('isDeeperThan', () => {
  it('treats primitives and null as depth zero', () => {
    expect(isDeeperThan('x', 0)).toBe(false);
    expect(isDeeperThan(null, 0)).toBe(false);
    expect(isDeeperThan(undefined, 0)).toBe(false);
  });

  it('counts the root object as the first level', () => {
    expect(isDeeperThan({}, 1)).toBe(false);
    expect(isDeeperThan({}, 0)).toBe(true);
  });

  it('allows exactly the maximum depth and rejects one more level', () => {
    expect(isDeeperThan(nested(10), 10)).toBe(false);
    expect(isDeeperThan(nested(11), 10)).toBe(true);
  });

  it('finds a deep branch next to shallow ones', () => {
    const body = { title: 'x', status: 'TODO', extra: { a: { b: { c: {} } } } };

    expect(isDeeperThan(body, 4)).toBe(true);
    expect(isDeeperThan(body, 5)).toBe(false);
  });

  it('handles very deep values without recursion', () => {
    expect(isDeeperThan(nested(100_000), 10)).toBe(true);
  });
});
