import { Response } from '@core/api-client';

import { dayWithin, formatSpan, Period } from './dates';
import { nameOf } from './person-name';
import { listed } from './texts';

export type Course = Response<'groups.show'>['courses'][number];
type Teaching = Course['teachers'][number];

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

export type FoundTeacher = Response<'teachers.index'>[number];

/** Says at once that somebody is not a colleague, so that nobody is chosen by mistake */
export function describeFound({ subjects, origin }: FoundTeacher) {
  if (origin === 'guardian') return 'Parent d’élève, ne travaille pas ici';
  if (origin === 'former_pupil') return 'Ancien élève, ne travaille pas ici';
  return subjects.length
    ? `Enseigne ${listed(subjects)}`
    : 'N’enseigne pas encore cette année';
}
