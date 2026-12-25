const LIST = new Intl.ListFormat('fr');

/** "2de A, 2de B et 2de C" */
export const listed = (names: string[]) => LIST.format(names);

/** "1 classe", "3 classes": in French, zero is singular */
export const counted = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count > 1 ? many : one}`;

/** To compare what is typed with a name, whatever the accents and the capitals */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

/** "3 h", "2 h 30", from a number of minutes */
export function formatHours(minutes: number | null) {
  if (minutes === null) return '';
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}
