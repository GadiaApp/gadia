import { Response } from '@core/api-client';
import { ROLE_NAMES } from '@shared/roles';

export type ListedPerson = Response<'people.index'>['people'][number];

/** "Personnel, responsable": the function tells what somebody of the staff does */
export function describeType({ roles }: ListedPerson) {
  const names = [
    roles.includes('pupil') && 'élève',
    roles.some((role) => role !== 'pupil' && role !== 'guardian') &&
      'personnel',
    roles.includes('guardian') && 'responsable',
  ].filter((name) => name !== false);
  const text = names.join(', ') || 'aucun';
  return text[0].toUpperCase() + text.slice(1);
}

/** "2de B", "Vie scolaire (Seconde)" or "Mathématiques" */
export function describeFunction({
  classes,
  functions,
  subjects,
}: ListedPerson) {
  const roles = functions.map(({ role, levels }) =>
    levels.length
      ? `${ROLE_NAMES[role]} (${levels.join(', ')})`
      : ROLE_NAMES[role],
  );
  return [...classes, ...roles, ...subjects].join(', ');
}

const count = (number: number | null, name: string) =>
  number ? `${number} ${name}${number > 1 ? 's' : ''}` : '';

/** Empty without any link, and for those who cannot read them */
export const describeLinks = ({ guardians, children }: ListedPerson) =>
  [count(guardians, 'responsable'), count(children, 'enfant')]
    .filter(Boolean)
    .join(', ');
