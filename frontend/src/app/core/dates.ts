// Даты YYYY-MM-DD (spec 5: срок — дата без времени). Всё по локальным
// компонентам даты, не через toISOString(): та переводит в UTC, и в поясе
// UTC+ дата сдвинулась бы на день назад (spec 9.3).

const shortDate = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
});
const longDate = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

// Полночь этого дня по местному времени.
export function fromIsoDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);

  return new Date(year, month - 1, day);
}

// «Сегодня» по часам браузера. Сервер и браузер работают на одной машине,
// поэтому пояс у них один (spec 4, решение 7).
export function todayIsoDate(): string {
  return toIsoDate(new Date());
}

// «Dec 14» для текущего года, «Dec 14, 2027» — для другого.
export function formatDueDate(isoDate: string, today: string): string {
  const date = fromIsoDate(isoDate);
  const sameYear = isoDate.slice(0, 4) === today.slice(0, 4);

  return (sameYear ? shortDate : longDate).format(date);
}
