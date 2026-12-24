import { SignedInAccount } from '@core/session';

export const ROLE_NAMES: Record<SignedInAccount['roles'][number], string> = {
  pupil: 'Élève',
  guardian: 'Responsable',
  teacher: 'Enseignant',
  school_life: 'Vie scolaire',
  management: 'Direction',
  admin: 'Administrateur',
};

/** The most useful first, for somebody who has several roles */
const SPACES: [SignedInAccount['roles'][number], string][] = [
  ['management', 'direction'],
  ['school_life', 'vie scolaire'],
  ['admin', 'administration'],
  ['teacher', 'enseignant'],
  ['guardian', 'famille'],
  ['pupil', 'élève'],
];

export const spaceOf = (roles: SignedInAccount['roles']) =>
  SPACES.find(([role]) => roles.includes(role))?.[1] ?? null;
