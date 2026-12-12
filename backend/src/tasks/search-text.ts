// Значение Task.searchText (spec 5, 7.4): название и описание в нижнем
// регистре. toLowerCase(), а не toLocaleLowerCase(): результат не зависит
// от локали машины. Перевод строки между ними — чтобы поиск в F4 не находил
// фразу, склеенную из конца названия и начала описания.
export function toSearchText(title: string, description: string): string {
  return `${title}\n${description}`.toLowerCase();
}
