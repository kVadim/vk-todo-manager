import {
  hasFilters,
  parseTaskQuery,
  toApiParams,
  toQueryParams,
} from './task-query';

// Фильтры задач (spec 9.1, 9.4): разбор адреса, запись в адрес и в запрос API.
describe('task query', () => {
  // Недопустимые значения ведут себя как отсутствующий параметр.
  it('keeps valid values from the URL params', () => {
    expect(
      parseTaskQuery({
        q: 'milk',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        due: 'week',
      }),
    ).toEqual({
      search: 'milk',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      due: 'week',
    });
  });

  it('ignores values outside the allowed sets', () => {
    expect(
      parseTaskQuery({ status: 'FOO', priority: 'urgent', due: 'later' }),
    ).toEqual({});
  });

  it('ignores a repeated param that arrives as an array', () => {
    expect(parseTaskQuery({ q: ['a', 'b'], status: ['TODO', 'DONE'] })).toEqual(
      {},
    );
  });

  it('trims the search and cuts it to 200 characters', () => {
    expect(parseTaskQuery({ q: '  milk  ' })).toEqual({ search: 'milk' });
    expect(parseTaskQuery({ q: '   ' })).toEqual({});
    expect(parseTaskQuery({ q: 'a'.repeat(300) }).search).toBe('a'.repeat(200));
  });

  it('treats due=all as no due filter', () => {
    expect(parseTaskQuery({ due: 'all' })).toEqual({});
  });

  it('writes the search as q and drops empty values and due=all', () => {
    expect(
      toQueryParams({
        search: 'milk',
        status: undefined,
        priority: 'LOW',
        due: 'all',
      }),
    ).toEqual({ q: 'milk', priority: 'LOW' });
  });

  it('writes the search as search in the API params', () => {
    expect(
      toApiParams({ search: 'milk', status: 'TODO', due: 'today' }),
    ).toEqual({ search: 'milk', status: 'TODO', due: 'today' });
    expect(toApiParams({ search: '', due: 'all' })).toEqual({});
  });

  it('reports filters only when a search or a filter is set', () => {
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ due: 'all' })).toBe(false);
    expect(hasFilters({ search: 'milk' })).toBe(true);
    expect(hasFilters({ priority: 'HIGH' })).toBe(true);
  });
});
