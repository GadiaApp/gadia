const MOST_MINUTES = 3000;

/** 90 for "1,5". Null when nothing is written, and undefined when it is not a duration. */
export function readHours(text: string) {
  const typed = text.trim().replace(',', '.');
  if (!typed) return null;
  const minutes = Math.round(Number(typed) * 60);
  return minutes >= 1 && minutes <= MOST_MINUTES ? minutes : undefined;
}

/** "1,5" for 90 */
export const writeHours = (minutes: number | null) =>
  minutes === null
    ? ''
    : String(Math.round((minutes / 60) * 100) / 100).replace('.', ',');
