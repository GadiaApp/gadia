const FORMAT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
});

const DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeZone: 'UTC',
});

/** In French, the first day of a month is "1er" */
const withFirst = (text: string) => text.replace(/\b1 (?=\p{L})/u, '1er ');

/** "24 décembre 2026", from "2026-12-24" */
export const formatDay = (day: string) =>
  withFirst(DAY_FORMAT.format(new Date(day)));

/** "Du 4 au 8", with whole dates, or only the end that is known */
export function formatPeriod(from: string, until: string | null) {
  if (until) return `Du ${formatDay(from)} au ${formatDay(until)}`;
  return from > today()
    ? `À partir du ${formatDay(from)}`
    : `Depuis le ${formatDay(from)}`;
}

const SHORT_DAY_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

/** "24 décembre", when the year is already known */
export const formatShortDay = (day: string) =>
  withFirst(SHORT_DAY_FORMAT.format(new Date(day)));

/** "du 3 au 21 mars", within a school year */
export function formatSpan(from: string, until: string) {
  const isSameMonth = from.slice(0, 7) === until.slice(0, 7);
  const start = formatShortDay(from);
  return `du ${isSameMonth ? start.split(' ')[0] : start} au ${formatShortDay(until)}`;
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

export interface Period {
  startsOn: string;
  endsOn: string;
}

/** Today, or the nearest day of a year that is over or to come */
export function dayWithin({ startsOn, endsOn }: Period) {
  const day = today();
  if (day < startsOn) return startsOn;
  return day > endsOn ? endsOn : day;
}

/**
 * "24 décembre 2026 à 18:05", at the time of the device.
 */
export const formatMoment = (date: string) =>
  withFirst(FORMAT.format(new Date(date)));

const WEEKDAY_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

/** "Jeudi 24 décembre", at the time of the device */
export const formatToday = () => {
  const text = withFirst(WEEKDAY_FORMAT.format(new Date()));
  return text[0].toUpperCase() + text.slice(1);
};
