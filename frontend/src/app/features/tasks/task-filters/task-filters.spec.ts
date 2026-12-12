import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import type { TaskQuery } from '@vk-todo/shared';
import { TaskFilters } from './task-filters';

// Панель поиска и фильтров (spec 9.4): поиск уходит через 300 мс после
// последнего ввода, выбор фильтра — сразу и вместе с набранным поиском.
describe('TaskFilters', () => {
  let fixture: ComponentFixture<TaskFilters>;
  let emitted: TaskQuery[];

  function setup(query: TaskQuery = {}): TaskFilters {
    fixture = TestBed.createComponent(TaskFilters);
    emitted = [];
    fixture.componentInstance.queryChange.subscribe((value) =>
      emitted.push(value),
    );
    fixture.componentRef.setInput('query', query);
    TestBed.tick();

    return fixture.componentInstance;
  }

  function searchField(): HTMLInputElement {
    return fixture.nativeElement.querySelector('input[type="search"]');
  }

  function resetButton(): HTMLButtonElement | undefined {
    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    );

    return buttons.find((button) => button.textContent?.includes('Reset'));
  }

  function type(text: string): void {
    const field = searchField();
    field.value = text;
    field.dispatchEvent(new Event('input'));
  }

  beforeEach(() => vi.useFakeTimers());

  afterEach(() => vi.useRealTimers());

  it('emits the search 300 ms after the input and not earlier', () => {
    setup();

    type('milk');
    vi.advanceTimersByTime(299);
    expect(emitted).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(emitted).toEqual([{ search: 'milk' }]);
  });

  it('restarts the timer on every input and emits once', () => {
    setup();

    type('m');
    vi.advanceTimersByTime(200);
    type('mi');
    vi.advanceTimersByTime(200);
    expect(emitted).toEqual([]);

    vi.advanceTimersByTime(100);
    expect(emitted).toEqual([{ search: 'mi' }]);
  });

  it('emits a trimmed search and no search for blank text', () => {
    setup({ search: 'milk' });

    type('  bread ');
    vi.advanceTimersByTime(300);
    type('   ');
    vi.advanceTimersByTime(300);

    expect(emitted).toEqual([{ search: 'bread' }, { search: undefined }]);
  });

  it('emits a chosen filter at once with the typed search', () => {
    const filters = setup({ priority: 'HIGH' });

    type('milk');
    filters.changeStatus('DONE');
    vi.advanceTimersByTime(300);

    expect(emitted).toEqual([
      { search: 'milk', priority: 'HIGH', status: 'DONE' },
    ]);
  });

  it('removes a filter when All is chosen', () => {
    const filters = setup({ status: 'TODO', due: 'today' });

    filters.changeStatus('all');
    filters.changeDue('all');

    expect(emitted).toEqual([
      { status: undefined, due: 'today' },
      { status: 'TODO', due: undefined },
    ]);
  });

  it('shows Reset filters only when a filter or search is set', () => {
    setup();
    expect(resetButton()).toBeUndefined();

    fixture.componentRef.setInput('query', { search: 'milk' });
    TestBed.tick();
    expect(resetButton()).toBeDefined();
  });

  it('emits an empty query and clears the field on reset', () => {
    setup({ search: 'milk', status: 'DONE' });
    type('milk b');

    resetButton()?.click();
    TestBed.tick();
    vi.advanceTimersByTime(300);

    expect(emitted).toEqual([{}]);
    expect(searchField().value).toBe('');
  });

  it('keeps the typed trailing space when the query gets the trimmed text', () => {
    setup();
    type('buy ');
    vi.advanceTimersByTime(300);

    fixture.componentRef.setInput('query', { search: 'buy' });
    TestBed.tick();

    expect(searchField().value).toBe('buy ');
  });

  it('updates the field when the query changes from outside', () => {
    setup({ search: 'milk' });
    expect(searchField().value).toBe('milk');

    fixture.componentRef.setInput('query', {});
    TestBed.tick();

    expect(searchField().value).toBe('');
  });
});
