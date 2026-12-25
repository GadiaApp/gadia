import { Response } from '@core/api-client';

type Account = Response<'people.index'>['people'][number]['account'];

interface Named {
  firstName: string;
  lastName: string;
}

export const nameOf = ({ firstName, lastName }: Named) =>
  `${firstName} ${lastName}`;

/** In the logs, that keep the lines about somebody who was deleted since */
export const loggedName = (
  person: { firstName: string | null; lastName: string | null } | null,
) =>
  person?.firstName && person.lastName
    ? `${person.firstName} ${person.lastName}`
    : 'Une personne supprimée';

/** As in a register: the family name first */
export const listedName = ({ firstName, lastName }: Named) =>
  `${lastName} ${firstName}`;

export const ACCOUNT_STATES = {
  none: { label: 'Sans compte', tone: 'neutral', icon: 'minus-circle' },
  pending: { label: 'Jamais activé', tone: 'warning', icon: 'clock' },
  active: { label: 'Actif', tone: 'success', icon: 'check-circle' },
  disabled: { label: 'Désactivé', tone: 'danger', icon: 'prohibit' },
} as const;

export const stateOf = (account: Account) =>
  ACCOUNT_STATES[account?.status ?? 'none'];
