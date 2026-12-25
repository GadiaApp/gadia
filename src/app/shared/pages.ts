import { IconName } from '@gadia/aether-ui';

import { Abilities } from '@core/abilities';

/**
 * Page of the application, as the menu and the home present it.
 */
export interface PageEntry {
  address: string;
  icon: IconName;
  label: string;

  /** What the page is for, in one sentence */
  detail: string;
  button: string;
  isOpen: (abilities: Abilities) => boolean;
}

export const SCHOOL_PAGES: PageEntry[] = [
  {
    address: '/personnes',
    icon: 'users',
    label: 'Personnes',
    detail:
      'Retrouvez un élève ou un responsable, et imprimez les codes d’une classe.',
    button: 'Ouvrir la liste',
    isOpen: (abilities) => abilities.can('family_account.manage'),
  },
  {
    address: '/personnel',
    icon: 'identification-badge',
    label: 'Personnel',
    detail: 'Donnez ou terminez un rôle dans l’établissement.',
    button: 'Gérer le personnel',
    isOpen: (abilities) => abilities.can('staff.manage'),
  },
  {
    address: '/prets',
    icon: 'key',
    label: 'Prêts de droits',
    detail: 'Prêtez vos droits à un collègue pendant une absence.',
    button: 'Voir les prêts',
    isOpen: (abilities) => abilities.canLend(),
  },
];
