import { Response } from '@core/api-client';

import { formatSpan, today } from './dates';
import { nameOf } from './person-name';
import { listed } from './texts';

export type Course = Response<'groups.show'>['courses'][number];
type Teaching = Course['teachers'][number];

interface Period {
  startsOn: string;
  endsOn: string;
}

/** Today, or the nearest day of a year that is over or to come */
function dayWithin({ startsOn, endsOn }: Period) {
  const day = today();
  if (day < startsOn) return startsOn;
  return day > endsOn ? endsOn : day;
}

/** Nobody teaches it on the day that the page shows */
export function hasNoTeacher({ teachers }: Course, year: Period) {
  const day = dayWithin(year);
  return !teachers.some(
    ({ startsOn, endsOn }) =>
      startsOn <= day && (endsOn === null || endsOn >= day),
  );
}

/**
 * Who teaches a course: those of the whole year on one line, then one line for each of the
 * others, with their dates.
 */
export function describeTeachers({ teachers }: Course, year: Period) {
  const isWhole = ({ startsOn, endsOn }: Teaching) =>
    startsOn <= year.startsOn && (endsOn === null || endsOn >= year.endsOn);
  const whole = teachers.filter(isWhole);
  const others = teachers.filter((teaching) => !isWhole(teaching));
  const names = listed(whole.map(({ teacher }) => nameOf(teacher)));
  const suffix =
    whole.length > 1 ? ', ensemble' : others.length ? ', toute l’année' : '';
  return {
    whole: names && `${names}${suffix}`,
    others: others.map(
      ({ teacher, startsOn, endsOn }) =>
        `${nameOf(teacher)}, ${formatSpan(startsOn, endsOn ?? year.endsOn)}`,
    ),
  };
}
