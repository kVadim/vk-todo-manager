import { toSearchText } from './search-text.js';

// Значение Task.searchText: название + перевод строки + описание, в нижнем
// регистре (spec 5, 7.4).
describe('toSearchText', () => {
  it('lowercases the title and the description', () => {
    expect(toSearchText('Buy MILK', 'Two LITRES')).toBe('buy milk\ntwo litres');
  });

  it('lowercases Cyrillic text', () => {
    const result = toSearchText('Привет МИР', 'Описание ЗАДАЧИ');

    expect(result.startsWith('привет мир')).toBe(true);
    expect(result).toBe('привет мир\nописание задачи');
  });

  it('keeps a newline between the title and an empty description', () => {
    expect(toSearchText('Title', '')).toBe('title\n');
  });

  it('does not join the end of the title with the start of the description', () => {
    expect(toSearchText('alpha', 'beta')).not.toContain('alphabeta');
  });
});
