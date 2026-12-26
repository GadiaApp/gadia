import { SchoolYear } from '@core/school-years';

const byDay = (a: SchoolYear, b: SchoolYear) =>
  a.startsOn.localeCompare(b.startsOn);

/** The year that is being prepared: the one asked, or else the nearest one to come */
export function findNext(years: SchoolYear[], id?: string) {
  const upcoming = years
    .filter(({ state }) => state === 'upcoming')
    .sort(byDay);
  return upcoming.find((year) => year.id === id) ?? upcoming.at(0) ?? null;
}

/** The year just before another one, or the last one of the school */
export function findFormer(years: SchoolYear[], next: SchoolYear | null) {
  return (
    years
      .filter((year) => !next || year.startsOn < next.startsOn)
      .sort(byDay)
      .at(-1) ?? null
  );
}
