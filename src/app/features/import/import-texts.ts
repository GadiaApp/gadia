import { ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';

export type ShownImport = Response<'imports.show'>;
export type CsvFile = ShownImport['files'][number];
export type CsvKind = CsvFile['kind'];
export type OfficialKind = ShownImport['missing'][number];
export type Source = ShownImport['source'];

export const isOpen = ({ state }: { state: ShownImport['state'] }) =>
  ['draft', 'checking', 'ready', 'applying'].includes(state);

export const SOURCE_NAMES: Record<Source, string> = {
  official: 'SIECLE et STS-Web',
  csv: 'Fichiers CSV',
};

interface OfficialText {
  name: string;
  detail: string;
  missing: string;
}

/** In the order in which they are shown */
export const OFFICIAL_FILES: Record<OfficialKind, OfficialText> = {
  sts: {
    name: 'Emploi du temps STS-Web',
    detail: 'Matières, classes, professeurs',
    missing: 'Les professeurs et leurs enseignements ne seront pas mis à jour.',
  },
  siecle_nomenclature: {
    name: 'Nomenclatures',
    detail: 'Codes des matières et des niveaux',
    missing: 'Le niveau de certaines classes peut manquer.',
  },
  siecle_structures: {
    name: 'Structures',
    detail: 'Classes et groupes',
    missing: 'Le nom complet de certaines classes peut manquer.',
  },
  siecle_pupils: {
    name: 'Élèves',
    detail: 'Fiches et classes des élèves',
    missing: 'Les élèves ne seront pas mis à jour.',
  },
  siecle_guardians: {
    name: 'Responsables',
    detail: 'Responsables et coordonnées',
    missing: 'Les responsables ne seront pas mis à jour.',
  },
};

/** What a CSV file can hold. The first ones are those that every school needs. */
export const CSV_KINDS: Record<CsvKind, string> = {
  pupils: 'Élèves',
  guardians: 'Responsables',
  teachers: 'Professeurs',
  groups: 'Classes et groupes',
  memberships: 'Inscriptions aux groupes',
  courses: 'Enseignements',
  rooms: 'Salles',
};

const FIELD_NAMES: Record<string, string> = {
  lastName: 'Nom de famille',
  firstName: 'Prénom',
  usageName: 'Nom d’usage',
  birthDate: 'Date de naissance',
  birthPlace: 'Lieu de naissance',
  nationalNumber: 'INE',
  staffNumber: 'NUMEN',
  className: 'Classe',
  groupNames: 'Groupes',
  email: 'Adresse e-mail',
  phone: 'Téléphone',
  address: 'Adresse postale',
  origin: 'Numéro dans l’autre logiciel',
  access: 'Niveau d’accès',
  pupilOrigin: 'Numéro de l’élève',
  pupilLastName: 'Nom de l’élève',
  pupilFirstName: 'Prénom de l’élève',
  pupilBirthDate: 'Date de naissance de l’élève',
  subjects: 'Matières',
  subject: 'Matière',
  groupKind: 'Classe ou groupe : la sorte',
  level: 'Niveau',
  group: 'Groupe',
  place: 'Classe ou groupe',
  teacher: 'Professeur',
  hours: 'Durée par semaine',
  site: 'Site',
  types: 'Types de salle',
  capacity: 'Nombre de places',
};

export function nameField(kind: CsvKind, field: string) {
  if (field !== 'name') return FIELD_NAMES[field] ?? field;
  return kind === 'rooms' ? 'Nom de la salle' : 'Nom de la classe ou du groupe';
}

export interface Refusal {
  file: string;
  heading: string;
  advice: string;
}

type Reason = Omit<Refusal, 'file'>;

const REFUSALS: Record<string, Reason> = {
  E_FILE_OTHER_SCHOOL: {
    heading: 'Ce fichier vient d’un autre établissement',
    advice:
      'Son code n’est pas celui de votre établissement ou des autres fichiers. Exportez-le depuis votre établissement.',
  },
  E_FILE_OTHER_YEAR: {
    heading: 'Ce fichier concerne une autre année',
    advice: 'Choisissez la bonne année, puis exportez-le de nouveau.',
  },
  E_FILE_UNREADABLE: {
    heading: 'Ce fichier est illisible',
    advice:
      'Il est sans doute incomplet. Téléchargez-le de nouveau, sans l’ouvrir dans un autre logiciel.',
  },
  E_FILE_UNKNOWN: {
    heading: 'Ce fichier n’est pas un de ceux que Gadia attend',
    advice: 'Vérifiez la liste des fichiers, plus bas.',
  },
  E_FILE_NO_ORIGIN: {
    heading: 'Ce fichier ne dit pas d’où il vient',
    advice:
      'Il manque le code de l’établissement ou l’année. Exportez-le de nouveau.',
  },
  E_FILE_EMPTY: {
    heading: 'Ce fichier est vide',
    advice: 'Il ne contient rien à importer. Exportez-le de nouveau.',
  },
  E_FILE_TOO_LONG: {
    heading: 'Ce fichier a trop de lignes ou de colonnes',
    advice: 'Séparez-le en plusieurs fichiers.',
  },
  E_FILE_SIZE: {
    heading: 'Ce fichier est trop lourd',
    advice: '20 Mo au plus pour SIECLE et STS-Web, 5 Mo pour un fichier CSV.',
  },
  E_TOO_MANY_FILES: {
    heading: 'Il y a trop de fichiers',
    advice:
      'Un import reçoit 10 fichiers CSV au plus, et un seul fichier de chaque sorte dans un ZIP.',
  },
};

export const WRONG_SORT: Record<Source, Reason> = {
  official: {
    heading: 'Gadia attend un fichier XML ou ZIP',
    advice: 'Ne l’ouvrez pas dans un autre logiciel avant de le déposer.',
  },
  csv: {
    heading: 'Gadia attend un fichier CSV',
    advice: 'Dans votre tableur, enregistrez-le au format CSV.',
  },
};

/** Null when the problem is not the file: the network, or the import itself */
export const explainRefusal = ({ code }: ApiFailure): Reason | null =>
  REFUSALS[code] ?? null;

const FAILURES: Record<string, string> = {
  E_IMPORT_OPEN:
    'Un autre import est déjà en cours. Rechargez la page pour le continuer ou l’abandonner.',
  E_IMPORT_CLOSED:
    'Cet import est terminé, abandonné ou expiré. Commencez-en un autre.',
  E_IMPORT_BUSY: 'Gadia travaille sur cet import. Réessayez dans un moment.',
  E_FILES_NOT_READY:
    'Un fichier a changé ou une colonne manque. Rechargez la page.',
  E_PREVIEW_CHANGED: 'L’aperçu a changé. Relisez-le avant de continuer.',
  E_DECISION_UNKNOWN:
    'Cette réponse ne correspond plus à l’aperçu. Relisez-le.',
  E_DOUBTS_LEFT: 'Il reste des personnes à vérifier.',
  E_SCHOOL_TO_CONFIRM:
    'Ce code n’est pas celui des fichiers. Vérifiez qu’ils viennent bien de votre établissement.',
  E_FILE_OTHER_SCHOOL:
    'Ces fichiers viennent d’un autre établissement. Changez-les.',
  E_COLUMN_UNKNOWN: 'Ce fichier a changé. Rechargez la page.',
  E_IMPORT_SOURCE: 'Cet import attend une autre sorte de fichiers.',
  E_STRUCTURE_NOT_FOUND:
    'Cet import ou ce fichier n’existe plus. Rechargez la page.',
};

export const describeImportFailure = (failure: ApiFailure) =>
  FAILURES[failure.code] ?? describeFailure(failure);
