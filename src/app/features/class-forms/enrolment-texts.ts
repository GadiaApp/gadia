import { ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { formatShortDay, today } from '@shared/dates';
import { nameOf } from '@shared/person-name';

export interface NamedPupil {
  id: string;
  firstName: string;
  lastName: string;
}

/** What has just been done, and how to undo it */
export interface Done {
  text: string;
  undo?: () => void;
}

/** "Léa Martin", or "3 élèves" */
export const describePupils = (pupils: NamedPupil[]) =>
  pupils.length === 1 ? nameOf(pupils[0]) : `${pupils.length} élèves`;

/** "Léa Martin est maintenant en 2de A", "3 élèves passeront en 2de A le 12 janvier" */
export function describeMove(pupils: NamedPupil[], place: string, day: string) {
  const isOne = pupils.length === 1;
  const who = describePupils(pupils);
  if (day <= today())
    return `${who} ${isOne ? 'est' : 'sont'} maintenant en ${place}`;
  return `${who} ${isOne ? 'passera' : 'passeront'} en ${place} le ${formatShortDay(day)}`;
}

const TEXTS: Record<string, string> = {
  E_LINK_OVERLAP:
    'déjà dans une classe, ou déjà dans ce groupe, à partir de cette date.',
  E_LINK_DATES: 'cette date est en dehors de l’année scolaire.',
};

/** Names the pupil who stops the change, when the API tells it */
export function describeRefusal(failure: ApiFailure, pupils: NamedPupil[]) {
  const pupil = pupils.find(({ id }) => id === failure.personId);
  const who = pupil ? nameOf(pupil) : 'Un des élèves';
  const text = TEXTS[failure.code];
  if (text) return `${who} : ${text}`;
  return pupil
    ? `${who} : ${describeFailure(failure)}`
    : describeFailure(failure);
}
