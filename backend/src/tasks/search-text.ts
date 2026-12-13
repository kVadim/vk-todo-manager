export function toSearchText(title: string, description: string): string {
  return `${title}\n${description}`.toLowerCase();
}
