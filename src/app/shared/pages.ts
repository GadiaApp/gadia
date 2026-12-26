import { IconName } from '@gadia/aether-ui';

import { Abilities } from '@core/abilities';

/**
 * Titles of the menu, in their order
 */
export const PAGE_GROUPS = [
  'Établissement',
  'Personnes',
  'Administration',
] as const;

export type PageGroup = (typeof PAGE_GROUPS)[number];

/**
 * Page of the application, as the menu and the home present it.
 */
export interface PageEntry {
  address: string;
  group: PageGroup;
  icon: IconName;
  label: string;

  /** What the page is for, in one sentence */
  detail: string;
  button: string;
  isOpen: (abilities: Abilities) => boolean;
}

export const SCHOOL_PAGES: PageEntry[] = [
  {
    address: '/classes',
    group: 'Établissement',
    icon: 'chalkboard-teacher',
    label: 'Classes et groupes',
    detail: 'Voyez les élèves et les professeurs de chaque classe.',
    button: 'Voir les classes',
    isOpen: (abilities) => abilities.can('structure.view'),
  },
  {
    address: '/enseignements',
    group: 'Établissement',
    icon: 'book-open-text',
    label: 'Enseignements',
    detail: 'Choisissez qui enseigne chaque matière, dans chaque classe.',
    button: 'Voir les enseignements',
    isOpen: (abilities) => abilities.can('class.manage'),
  },
  {
    address: '/matieres',
    group: 'Établissement',
    icon: 'bookmarks-simple',
    label: 'Matières',
    detail: 'Créez les matières, et dites qui peut les enseigner.',
    button: 'Voir les matières',
    isOpen: (abilities) => abilities.can('structure.manage'),
  },
  {
    address: '/salles',
    group: 'Établissement',
    icon: 'door-open',
    label: 'Salles',
    detail: 'Voyez les salles, leur type et leur nombre de places.',
    button: 'Voir les salles',
    isOpen: (abilities) => abilities.can('structure.view'),
  },
  {
    address: '/annee',
    group: 'Établissement',
    icon: 'calendar-dots',
    label: 'Année scolaire',
    detail: 'Voyez les trimestres, les vacances et les niveaux.',
    button: 'Voir l’année',
    isOpen: (abilities) => abilities.can('structure.view'),
  },
  {
    address: '/personnes',
    group: 'Personnes',
    icon: 'users',
    label: 'Personnes',
    detail:
      'Retrouvez un élève ou un responsable, et imprimez les codes d’une classe.',
    button: 'Ouvrir la liste',
    isOpen: (abilities) => abilities.can('family_account.manage'),
  },
  {
    address: '/personnel',
    group: 'Personnes',
    icon: 'identification-badge',
    label: 'Personnel',
    detail: 'Donnez ou terminez un rôle dans l’établissement.',
    button: 'Gérer le personnel',
    isOpen: (abilities) => abilities.can('staff.manage'),
  },
  {
    address: '/prets',
    group: 'Personnes',
    icon: 'key',
    label: 'Prêts de droits',
    detail: 'Prêtez vos droits à un collègue pendant une absence.',
    button: 'Voir les prêts',
    isOpen: (abilities) => abilities.canLend(),
  },
  {
    address: '/journal',
    group: 'Administration',
    icon: 'list-magnifying-glass',
    label: 'Journal',
    detail: 'Voyez qui s’est connecté, et qui a consulté ou modifié une fiche.',
    button: 'Lire le journal',
    isOpen: (abilities) => abilities.can('log.read'),
  },
  {
    address: '/reglages',
    group: 'Administration',
    icon: 'gear-six',
    label: 'Réglages',
    detail: 'Changez le nom et le logo de l’établissement, ou certains droits.',
    button: 'Ouvrir les réglages',
    isOpen: (abilities) => abilities.can('school.update'),
  },
];
