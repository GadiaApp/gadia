import { ChoiceOption } from '@gadia/aether-ui';

import { Response } from '@core/api-client';

export type StaffRole = Response<'staff.index'>[number];
export type Level = Response<'levels.index'>[number];
export type RoleName = StaffRole['role'];

export const ROLE_OPTIONS: ChoiceOption<RoleName>[] = [
  {
    value: 'school_life',
    label: 'Vie scolaire',
    hint: 'Suit les élèves et gère les comptes des familles.',
  },
  {
    value: 'management',
    label: 'Direction',
    hint: 'Comme la vie scolaire, et lit le journal.',
  },
  {
    value: 'admin',
    label: 'Administrateur',
    hint: 'Gère le personnel, les comptes et les réglages.',
  },
];
