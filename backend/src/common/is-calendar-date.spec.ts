import { isCalendarDate } from './is-calendar-date.js';

// Проверка строки YYYY-MM-DD как настоящей даты календаря (spec 5, 7.3).
describe('isCalendarDate', () => {
  it.each([
    '2026-01-01',
    '2026-12-31',
    '2028-02-29',
    '2000-02-29',
    '2026-02-28',
  ])('accepts the real date %s', (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  it.each([
    '2027-02-29',
    '2026-02-30',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
  ])('rejects the non-existent date %s', (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });

  // Год до 100 Date.UTC читает как 19xx, такая дата отклоняется.
  it('rejects a year below 100', () => {
    expect(isCalendarDate('0050-01-01')).toBe(false);
  });

  it.each([
    '1/12/2026',
    '2026-1-1',
    '2026/01/01',
    '20260101',
    ' 2026-01-01',
    '2026-01-01 ',
    '2026-01-01T00:00:00Z',
    '',
  ])('rejects the wrong format "%s"', (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });

  it.each([null, undefined, 20260101, {}, [], true, new Date()])(
    'rejects the non-string value %s',
    (value) => {
      expect(isCalendarDate(value)).toBe(false);
    },
  );
});
