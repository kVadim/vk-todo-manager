import { toSearchText } from './search-text.js';

// Cyrillic test strings as \u escapes, so the source stays ASCII:
// a mixed-case title and description and their lowercase forms.
const TITLE = '\u041f\u0440\u0438\u0432\u0435\u0442 \u041c\u0418\u0420';
const TITLE_LOWER = '\u043f\u0440\u0438\u0432\u0435\u0442 \u043c\u0438\u0440';
const DESCRIPTION =
  '\u041e\u043f\u0438\u0441\u0430\u043d\u0438\u0435 \u0417\u0410\u0414\u0410\u0427\u0418';
const DESCRIPTION_LOWER =
  '\u043e\u043f\u0438\u0441\u0430\u043d\u0438\u0435 \u0437\u0430\u0434\u0430\u0447\u0438';

describe('toSearchText', () => {
  it('lowercases the title and the description', () => {
    expect(toSearchText('Buy MILK', 'Two LITRES')).toBe('buy milk\ntwo litres');
  });

  it('lowercases Cyrillic text', () => {
    const result = toSearchText(TITLE, DESCRIPTION);

    expect(result.startsWith(TITLE_LOWER)).toBe(true);
    expect(result).toBe(`${TITLE_LOWER}\n${DESCRIPTION_LOWER}`);
  });

  it('keeps a newline between the title and an empty description', () => {
    expect(toSearchText('Title', '')).toBe('title\n');
  });

  it('does not join the end of the title with the start of the description', () => {
    expect(toSearchText('alpha', 'beta')).not.toContain('alphabeta');
  });
});
