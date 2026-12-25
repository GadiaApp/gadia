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

/** "2026-12-24", at the time of the device */
export const today = () => new Date().toLocaleDateString('sv');

/**
 * "24 décembre 2026 à 18:05", at the time of the device.
 */
export const formatMoment = (date: string) => FORMAT.format(new Date(date));
