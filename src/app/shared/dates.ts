const FORMAT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
});

/**
 * "24 décembre 2026 à 18:05", at the time of the device.
 */
export const formatMoment = (date: string) => FORMAT.format(new Date(date));
