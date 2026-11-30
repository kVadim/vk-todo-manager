// Работа с датами в формате YYYY-MM-DD (spec 5: срок задачи — дата без
// времени). Такие строки правильно сравниваются как строки.

// Дата по локальным компонентам. Не toISOString(): та переводит время в UTC,
// и после полуночи по Киеву получился бы вчерашний день (spec 7.1).
export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

// Сдвигает дату на days дней, в том числе назад. Считаем в UTC, поэтому
// переход на летнее время не сдвигает день. Нужна фильтру due (D + 6),
// уведомлениям (D + 3) и тестовым данным.
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));

  return shifted.toISOString().slice(0, 10);
}
