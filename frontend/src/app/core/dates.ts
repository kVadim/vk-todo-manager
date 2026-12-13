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

export function fromIsoDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);

  return new Date(year, month - 1, day);
}

export function todayIsoDate(): string {
  return toIsoDate(new Date());
}

export function formatDueDate(isoDate: string, today: string): string {
  const date = fromIsoDate(isoDate);
  const sameYear = isoDate.slice(0, 4) === today.slice(0, 4);

  return (sameYear ? shortDate : longDate).format(date);
}
