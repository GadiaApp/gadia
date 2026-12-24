import { Response } from '@core/api-client';

type Account = Response<'people.index'>['people'][number]['account'];

interface Named {
  firstName: string;
  lastName: string;
}

export const nameOf = ({ firstName, lastName }: Named) =>
  `${firstName} ${lastName}`;

/** As in a register: the family name first */
export const listedName = ({ firstName, lastName }: Named) =>
  `${lastName} ${firstName}`;

export const ACCOUNT_STATES = {
  none: { label: 'Sans compte', tone: 'neutral' },
  pending: { label: 'Jamais activé', tone: 'warning' },
  active: { label: 'Actif', tone: 'success' },
  disabled: { label: 'Désactivé', tone: 'danger' },
} as const;

export const stateOf = (account: Account) =>
  ACCOUNT_STATES[account?.status ?? 'none'];
