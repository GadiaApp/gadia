import { Response } from '@core/api-client';
import { formatDay } from '@shared/dates';
import { counted, formatHours, listed } from '@shared/texts';

import { OFFICIAL_FILES, ShownImport } from './import-texts';

export type Item = Response<'imports.items'>['items'][number];
export type ItemAction = Item['action'];
export type ItemSubject = Item['subject'];
export type Change = NonNullable<Item['values']['changes']>[number];
type Value = Change['from'];

/** Singular, then plural */
export const SUBJECT_NAMES: Record<ItemSubject, [string, string]> = {
  pupil: ['élève', 'élèves'],
  guardian: ['responsable', 'responsables'],
  teacher: ['professeur', 'professeurs'],
  group: ['classe ou groupe', 'classes et groupes'],
  membership: ['inscription à un groupe', 'inscriptions à un groupe'],
  link: [
    'lien entre un responsable et un élève',
    'liens entre un responsable et un élève',
  ],
  subject: ['matière', 'matières'],
  course: ['enseignement', 'enseignements'],
  head_teacher: ['professeur principal', 'professeurs principaux'],
  room: ['salle', 'salles'],
};
const SUBJECTS = Object.keys(SUBJECT_NAMES) as ItemSubject[];

export const nameSubject = (subject: ItemSubject, count: number) =>
  counted(count, ...SUBJECT_NAMES[subject]);

export type Counts = ShownImport['counts'];

export const countOf = (counts: Counts, ...actions: ItemAction[]) =>
  counts
    .filter(({ action }) => actions.includes(action))
    .reduce((total, { count }) => total + count, 0);

/** By subject, always in the same order */
export const splitBySubject = (counts: Counts, action: ItemAction) =>
  SUBJECTS.flatMap((subject) => {
    const found = counts.find(
      (one) => one.action === action && one.subject === subject,
    );
    return found ? [{ subject, count: found.count }] : [];
  });

const FIELDS: Record<string, string> = {
  lastName: 'nom de famille',
  firstName: 'prénom',
  usageName: 'nom d’usage',
  birthDate: 'date de naissance',
  birthPlace: 'lieu de naissance',
  nationalNumber: 'INE',
  staffNumber: 'NUMEN',
  contactEmail: 'adresse e-mail',
  phone: 'téléphone',
  postalAddress: 'adresse postale',
  className: 'classe',
  level: 'niveau',
  weeklyMinutes: 'durée par semaine',
  capacity: 'nombre de places',
  types: 'types de salle',
};

/** As in the middle of a sentence */
export const nameChanged = (field: string) => FIELDS[field] ?? field;

export function showValue(field: string, value: Value | undefined) {
  if (value === null || value === undefined || value === '') return 'vide';
  if (Array.isArray(value)) return value.length ? listed(value) : 'vide';
  if (field === 'birthDate') return formatDay(String(value));
  if (field === 'weeklyMinutes') return formatHours(Number(value));
  return String(value);
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** What a line adds or changes, one sentence each */
export function describeItem({ subject, values }: Item): string[] {
  const { changes = [], groups = [], subjects = [], teachers = [] } = values;
  const names = (list: { name: string }[]) =>
    listed(list.map((one) => one.name));
  return [
    ...changes.map(
      ({ field, from, to }) =>
        `${capital(nameChanged(field))} : ${showValue(field, from)}, puis ${showValue(field, to)}`,
    ),
    ...(subject === 'pupil' && values.className
      ? [`Classe : ${values.className}`]
      : []),
    ...(groups.length ? [`Groupes : ${names(groups)}`] : []),
    ...(subjects.length ? [`Matières : ${names(subjects)}`] : []),
    ...(teachers.length ? [`Professeurs : ${names(teachers)}`] : []),
    ...(subject === 'link' && values.pupil ? [`Élève : ${values.pupil}`] : []),
    ...(subject === 'group' && values.level
      ? [`Niveau : ${values.level}`]
      : []),
  ];
}

/** "Ligne 87 de eleves.csv". The files of the ministry have no line that a person could find. */
export function locate(
  { fileId, line }: Item,
  { files, officialFiles }: ShownImport,
) {
  const file = files.find(({ id }) => id === fileId);
  if (file) return `Ligne ${line} de ${file.name}`;
  const official = officialFiles.find(({ id }) => id === fileId);
  return official ? OFFICIAL_FILES[official.kind].name : '';
}

/** Why Gadia is not sure */
export const DOUBTS: Record<string, string> = {
  NAMESAKE: 'Le nom est le même, mais rien d’autre ne le confirme.',
  CLOSE_NAME: 'Né le même jour, avec un nom presque identique.',
  NUMBER_REUSED:
    'Le numéro est connu de Gadia, mais pour une fiche qui porte un autre nom.',
  NATIONAL_NUMBER_DIFFERS:
    'Même nom et même date de naissance, mais l’INE est différent.',
};

export interface Problem {
  problem: string;
  remedy: string;
}

const FIX_FILE = 'Corrigez cette valeur dans le fichier.';

/** A text with "%" receives the value of the file */
const PROBLEMS: Record<string, [string, string]> = {
  LINE_BROKEN: [
    'La ligne n’a pas le bon nombre de colonnes',
    'Vérifiez les séparateurs et les guillemets de cette ligne.',
  ],
  NAME_MISSING: ['Le nom est vide', 'Remplissez-le dans le fichier.'],
  NAME_WRONG: [
    'Le nom est trop long ou contient un caractère interdit',
    FIX_FILE,
  ],
  BIRTH_DATE_MISSING: [
    'Date de naissance vide',
    'Remplissez-la dans la fiche de l’élève.',
  ],
  BIRTH_DATE_UNREADABLE: [
    'La date de naissance « % » est illisible',
    'Écrivez-la sous la forme 27/01/2011.',
  ],
  EMAIL_WRONG: ['L’adresse e-mail « % » est incorrecte', FIX_FILE],
  PHONE_WRONG: ['Le téléphone « % » est incorrect', FIX_FILE],
  ADDRESS_WRONG: ['L’adresse postale est trop longue', FIX_FILE],
  NUMBER_WRONG: ['Le numéro « % » est incorrect', FIX_FILE],
  NATIONAL_NUMBER_WRONG: [
    'L’INE « % » est incorrect',
    'Il compte 11 caractères. Recopiez-le depuis la fiche de l’élève.',
  ],
  NATIONAL_NUMBER_TAKEN: [
    'L’INE « % » est déjà celui d’un autre élève',
    'Vérifiez les deux fiches.',
  ],
  BIRTH_PLACE_WRONG: ['Le lieu de naissance est trop long', FIX_FILE],
  STAFF_NUMBER_WRONG: ['Le NUMEN est incorrect', FIX_FILE],
  DUPLICATE: [
    'Cette ligne en répète une autre',
    'Gardez-en une seule dans le fichier.',
  ],
  STAFF_PERSON: [
    'Cette personne travaille dans l’établissement',
    'Demandez à un administrateur de l’ajouter depuis sa fiche.',
  ],
  SAME_PERSON: [
    'L’élève et le responsable sont la même personne',
    'Vérifiez les noms de cette ligne.',
  ],
  PLACE_MISSING: [
    'Ce nouvel élève n’a ni classe ni groupe',
    'Indiquez sa classe dans le fichier.',
  ],
  CLASS_UNKNOWN: [
    'La classe « % » n’existe pas',
    'Corrigez son nom, ou ajoutez-la dans Gadia.',
  ],
  GROUP_UNKNOWN: [
    'Le groupe « % » n’existe pas',
    'Corrigez son nom, ou ajoutez-le dans Gadia.',
  ],
  GROUP_CLOSED: [
    'Votre prêt de droits ne permet pas de changer « % »',
    'Demandez à la direction de faire cet import.',
  ],
  LEVEL_CLOSED: [
    'Votre prêt de droits ne permet pas de choisir le niveau « % »',
    'Demandez à la direction de faire cet import.',
  ],
  GROUP_KIND_UNKNOWN: [
    'Le type « % » est inconnu',
    'Écrivez Classe ou Groupe.',
  ],
  LEVEL_UNKNOWN: [
    'Le niveau « % » n’existe pas',
    'Corrigez son nom dans le fichier.',
  ],
  PUPIL_UNKNOWN: [
    'L’élève « % » est introuvable',
    'Vérifiez son nom, son prénom et sa date de naissance.',
  ],
  PUPIL_AMBIGUOUS: [
    'Plusieurs élèves correspondent à « % »',
    'Ajoutez le numéro de l’élève dans le fichier.',
  ],
  PUPIL_MISMATCH: [
    'Le numéro « % » est celui d’un élève qui a un autre nom',
    'Vérifiez le numéro et le nom de l’élève.',
  ],
  ACCESS_UNREADABLE: [
    'Le niveau d’accès « % » est inconnu',
    'Écrivez Complet, Suivi ou Aucun.',
  ],
  SUBJECT_MISSING: ['La matière est vide ou incorrecte', FIX_FILE],
  PLACE_UNKNOWN: [
    'La classe ou le groupe « % » n’existe pas',
    'Corrigez son nom, ou ajoutez-le dans Gadia.',
  ],
  PLACE_AMBIGUOUS: [
    'Une classe et un groupe s’appellent « % »',
    'Ajoutez cet enseignement depuis Gadia.',
  ],
  HOURS_UNREADABLE: [
    'La durée « % » est illisible',
    'Écrivez-la sous la forme 3 ou 1,5.',
  ],
  TEACHER_UNKNOWN: [
    'Le professeur « % » est introuvable',
    'Vérifiez son nom, ou ajoutez-le aux professeurs.',
  ],
  TEACHER_AMBIGUOUS: [
    'Plusieurs professeurs s’appellent « % »',
    'Choisissez le bon depuis Gadia.',
  ],
  TEACHER_REFUSED: [
    'Cette personne ne peut pas être ajoutée comme professeur ici',
    'C’est un élève, ou un membre d’une famille. Ajoutez-la depuis Gadia si c’est voulu.',
  ],
  COURSE_AMBIGUOUS: [
    'Plusieurs enseignements correspondent à cette ligne',
    'Changez le bon depuis Gadia.',
  ],
  OWN_COURSE: [
    'Vous ne pouvez pas vous ajouter vous-même',
    'Demandez à la direction de le faire.',
  ],
  OWN_FAMILY: [
    'Cette personne fait partie de votre famille',
    'Demandez à un collègue de le faire.',
  ],
  SITE_UNKNOWN: ['Le site « % » n’existe pas', 'Corrigez son nom.'],
  SITE_MISSING: [
    'Le site n’est pas indiqué',
    'Votre établissement en a plusieurs : ajoutez une colonne Site.',
  ],
  ROOM_TYPE_UNKNOWN: [
    'Le type de salle « % » n’existe pas',
    'Corrigez son nom.',
  ],
  CAPACITY_UNREADABLE: [
    'Le nombre de places « % » est illisible',
    'Écrivez un nombre entier.',
  ],
};

export function explainProblem({ reason, values }: Item): Problem {
  const [problem, remedy] = PROBLEMS[reason ?? ''] ?? [
    'Cette ligne ne peut pas être importée',
    'Vérifiez-la dans le fichier.',
  ];
  return {
    problem: values.value
      ? problem.replaceAll('%', () => values.value!)
      : problem.replaceAll(' « % »', ''),
    remedy,
  };
}

const NOTES: Record<string, string> = {
  PUPIL_IN_DOUBT: 'Attend votre décision sur cet élève.',
  PUPIL_SKIPPED: 'L’élève est ignoré, cette ligne aussi.',
  PUPIL_IN_ERROR: 'La ligne de l’élève est en erreur, celle-ci attend.',
  PUPIL_GONE: 'L’élève a quitté l’établissement.',
  TEACHER_IN_DOUBT: 'Attend votre décision sur ce professeur.',
  TEACHER_SKIPPED: 'Le professeur est ignoré, cette ligne aussi.',
  TEACHER_IN_ERROR: 'La ligne du professeur est en erreur, celle-ci attend.',
  TEACHER_WITHOUT_COURSE:
    'Un professeur principal doit avoir un enseignement. Celui-ci n’en a pas encore.',
  STAFF_RECORD:
    'La fiche d’un collègue ne change pas pendant un import. Un administrateur peut la modifier.',
  CONFIDENTIAL:
    'Ces coordonnées sont confidentielles. Changez-les depuis la fiche.',
  OWN_FAMILY:
    'C’est votre famille : un collègue doit s’occuper de cette ligne.',
  LEVEL_NOT_FOUND:
    'Gadia n’a pas trouvé le niveau de cette classe. Choisissez-le depuis Gadia.',
};

/** Why a line changes nothing, on purpose */
export function explainNote({ reason, values }: Item) {
  if (reason !== 'ACCESS_KEPT') return NOTES[reason ?? ''] ?? '';
  const pupil = values.pupil ?? 'l’élève';
  return values.isEnded
    ? `L’accès au dossier de ${pupil} a été retiré dans Gadia. Il reste retiré : pour le rendre, passez par la fiche de l’élève.`
    : `Le fichier demande plus d’accès au dossier de ${pupil}. L’accès ne change pas : pour l’augmenter, passez par la fiche de l’élève.`;
}
