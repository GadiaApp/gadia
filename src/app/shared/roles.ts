import { SignedInAccount } from '@core/session';

export const ROLE_NAMES: Record<SignedInAccount['roles'][number], string> = {
  pupil: 'Élève',
  guardian: 'Responsable',
  teacher: 'Enseignant',
  school_life: 'Vie scolaire',
  management: 'Direction',
  admin: 'Administrateur',
};
