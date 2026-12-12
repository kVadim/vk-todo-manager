import { formatDueDate, fromIsoDate, toIsoDate } from './dates';

// Даты YYYY-MM-DD по локальным компонентам (spec 9.3): день не сдвигается
// ни при переводе в строку, ни обратно.
describe('dates', () => {
  it('builds YYYY-MM-DD from local parts late in the day', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('builds a local midnight from YYYY-MM-DD', () => {
    const date = fromIsoDate('2026-12-14');

    expect([
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      date.getHours(),
    ]).toEqual([2026, 11, 14, 0]);
    expect(toIsoDate(date)).toBe('2026-12-14');
  });

  it('omits the year for the current year only', () => {
    expect(formatDueDate('2026-12-14', '2026-12-12')).toBe('Dec 14');
    expect(formatDueDate('2027-12-14', '2026-12-12')).toBe('Dec 14, 2027');
  });
});
