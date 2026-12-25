const FORMAT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
});

const DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeZone: 'UTC',
});

/** "24 décembre 2026", from "2026-12-24" */
export const formatDay = (day: string) => DAY_FORMAT.format(new Date(day));

/** "Du 4 au 8", with whole dates, or only the end that is known */
export function formatPeriod(from: string, until: string | null) {
  if (until) return `Du ${formatDay(from)} au ${formatDay(until)}`;
  return from > today()
    ? `À partir du ${formatDay(from)}`
    : `Depuis le ${formatDay(from)}`;
}

/**
 * Same day of the next year: "2027-12-24", from "2026-12-24". The 29th of February gives the
 * 28th, as in the API. A year still being typed gives nothing.
 */
export function yearAfter(day: string) {
  const [year, month, date] = day.split('-').map(Number);
  if (!date || year >= 9999) return '';
  const isLeapDay = month === 2 && date === 29;
  const next = [year + 1, month, isLeapDay ? 28 : date];
  return next
    .map((part, index) => String(part).padStart(index ? 2 : 4, '0'))
    .join('-');
}

/** "2026-12-24", at the time of the device */
export const today = () => new Date().toLocaleDateString('sv');

/**
 * "24 décembre 2026 à 18:05", at the time of the device.
 */
export const formatMoment = (date: string) => FORMAT.format(new Date(date));

const WEEKDAY_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

/** "Jeudi 24 décembre", at the time of the device */
export const formatToday = () => {
  const text = WEEKDAY_FORMAT.format(new Date());
  return text[0].toUpperCase() + text.slice(1);
};
