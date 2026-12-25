import { Response } from '@core/api-client';
import { nameOf } from '@shared/person-name';
import { counted, listed } from '@shared/texts';

export type ListedGroup = Response<'groups.overview'>['groups'][number];

/** What a class or a group still needs, the most urgent first */
export function describeMissing(group: ListedGroup) {
  const { kind, pupils, headTeachers, coursesWithoutTeacher } = group;
  return [
    coursesWithoutTeacher > 0 &&
      `${counted(coursesWithoutTeacher, 'enseignement')} sans professeur`,
    kind === 'class' &&
      !headTeachers.length &&
      'Professeur principal à choisir',
    !pupils && 'Aucun élève',
  ].filter((text) => text !== false);
}

export const describeHeads = ({ headTeachers }: ListedGroup) =>
  listed(headTeachers.map(nameOf));

export function countKinds(groups: ListedGroup[]) {
  const classes = groups.filter(({ kind }) => kind === 'class').length;
  return `${counted(classes, 'classe')}, ${counted(groups.length - classes, 'groupe')}`;
}

/** The names that several pupils share, such as "Lucas Bernard" */
export function findNamesakes(
  pupils: { firstName: string; lastName: string }[],
) {
  const names = pupils.map(nameOf);
  return [...new Set(names.filter((name, at) => names.indexOf(name) !== at))];
}
