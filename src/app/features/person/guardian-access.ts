import { ChoiceOption } from '@gadia/aether-ui';

export type GuardianAccess = 'full' | 'follow' | 'none';

export const ACCESS_NAMES: Record<GuardianAccess, string> = {
  full: 'Accès complet',
  follow: 'Suivi',
  none: 'Aucun accès',
};

export const ACCESS_OPTIONS: ChoiceOption<GuardianAccess>[] = [
  {
    value: 'full',
    label: ACCESS_NAMES.full,
    hint: 'Consulte le dossier de l’élève et agit pour lui.',
  },
  {
    value: 'follow',
    label: ACCESS_NAMES.follow,
    hint: 'Consulte le dossier de l’élève, sans pouvoir agir.',
  },
  {
    value: 'none',
    label: ACCESS_NAMES.none,
    hint: 'Ne voit plus rien de l’élève. L’établissement garde son nom.',
  },
];
