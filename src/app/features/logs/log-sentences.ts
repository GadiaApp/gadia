import { Action } from '@core/abilities';
import { Response } from '@core/api-client';
import { formatDay } from '@shared/dates';
import { loggedName } from '@shared/person-name';
import { ROLE_NAMES } from '@shared/roles';

export type SecurityEvent = Response<'logs.security'>['events'][number];
export type Access = Response<'logs.accesses'>['accesses'][number];
export type Kind = SecurityEvent['kind'];

/** "d’Enzo", "de Paul" */
const of = (name: string) =>
  /^[aeiouhàâäéèêëîïôöûü]/i.test(name) ? `d’${name}` : `de ${name}`;

const inside = (person: Parameters<typeof loggedName>[0]) =>
  loggedName(person).replace(/^Une personne/, 'une personne');

const capitalised = (text: string) => text[0].toUpperCase() + text.slice(1);

const roleOf = (detail: string | null) =>
  (ROLE_NAMES as Record<string, string>)[detail ?? ''] ?? 'inconnu';

const GUARDIAN_ACCESS: Record<string, string> = {
  full: 'complet',
  follow: 'limité au suivi',
  none: 'retiré',
};

const SETTINGS: Record<string, string> = {
  'teacher.pupil.guardians':
    'Accès des enseignants aux responsables de leurs élèves',
};

function describeSetting(detail: string | null) {
  const [key, state] = (detail ?? '').split(' ');
  const name = SETTINGS[key] ?? 'Réglage des droits';
  return `${name} : ${state === 'on' ? 'activé' : 'désactivé'}`;
}

const DAY = String.raw`\d{4}-\d{2}-\d{2}`;
const TEACHING = new RegExp(`^(.*) \\| (${DAY})(?: / (${DAY}))?$`);

const isRealDay = (day: string) => !Number.isNaN(Date.parse(day));

/**
 * ": EPS | 2de A, du 3 mars 2027 au 21 mars 2027", from "EPS | 2de A | 2027-03-03 / 2027-03-21".
 * The names are shown as they are: they can hold any sign. A detail of another shape is shown
 * whole, because one line must never stop the log.
 */
function describeTeaching(detail: string | null) {
  if (!detail) return '';
  const [, names, from, until] = TEACHING.exec(detail) ?? [];
  if (!names || ![from, until ?? from].every(isRealDay)) return ` : ${detail}`;
  const period = until
    ? `du ${formatDay(from)} au ${formatDay(until)}`
    : `à partir du ${formatDay(from)}`;
  return ` : ${names}, ${period}`;
}

/**
 * What happened, about a person whose name is given. A kind added to the API does not compile
 * until it has a sentence here.
 */
const EVENTS: Record<Kind, (name: string, detail: string | null) => string> = {
  signed_in: (name) => `Connexion ${of(name)}`,
  sign_in_failed: (name) => `Connexion refusée à ${name}`,
  sign_in_blocked: (name) =>
    `Connexion ${of(name)} bloquée après trop de tentatives`,
  signed_out: (name) => `Déconnexion ${of(name)}`,
  code_issued: (name) => `Code d’activation créé pour ${name}`,
  code_refused: (name) => `Code d’activation refusé à ${name}`,
  activated: (name) => `Compte ${of(name)} activé`,
  account_disabled: (name) => `Compte ${of(name)} désactivé`,
  account_enabled: (name) => `Compte ${of(name)} réactivé`,
  confidentiality_changed: (name, detail) =>
    `Coordonnées ${of(name)} ${detail === 'on' ? 'rendues confidentielles' : 'qui ne sont plus confidentielles'}`,
  guardian_access_changed: (name, detail) =>
    `Accès ${of(name)}, responsable d’un élève : ${GUARDIAN_ACCESS[detail ?? ''] ?? 'modifié'}`,
  role_given: (name, detail) => `Rôle ${roleOf(detail)} donné à ${name}`,
  role_ended: (name, detail) => `Rôle ${roleOf(detail)} terminé pour ${name}`,
  password_changed: (name) => `Mot de passe ${of(name)} changé`,
  password_refused: (name) => `Mot de passe actuel refusé à ${name}`,
  password_link_sent: (name) => `Lien de mot de passe envoyé à ${name}`,
  password_reset: (name) => `Mot de passe ${of(name)} changé avec un lien`,
  recovery_email_changed: (name, detail) =>
    `Adresse de récupération ${of(name)} ${detail === 'removed' ? 'retirée' : 'enregistrée'}`,
  second_step_abandoned: (name) =>
    `Mot de passe ${of(name)} accepté, sans le code de vérification ensuite`,
  sessions_closed: (name) => `Appareils ${of(name)} déconnectés`,
  mfa_added: (name) => `Double authentification ${of(name)} activée`,
  mfa_removed: (name) => `Double authentification ${of(name)} retirée`,
  mfa_refused: (name) => `Code de vérification refusé à ${name}`,
  backup_codes_renewed: (name) => `Codes de secours ${of(name)} renouvelés`,
  backup_code_used: (name) => `Code de secours utilisé par ${name}`,
  right_lent: (name) => `Droits prêtés à ${name}`,
  right_returned: (name) => `Droits prêtés à ${name}, puis repris`,
  setting_changed: (_name, detail) => describeSetting(detail),
  school_changed: (_name, detail) =>
    detail === 'logo'
      ? 'Logo de l’établissement changé'
      : 'Nom de l’établissement changé',
  teaching_given: (name, detail) =>
    `Enseignement donné à ${name}${describeTeaching(detail)}`,
  teaching_changed: (name, detail) =>
    `Enseignement ${of(name)} modifié${describeTeaching(detail)}`,
  teaching_ended: (name, detail) =>
    `Enseignement ${of(name)} terminé${describeTeaching(detail)}`,
};

/** Recorded by Gadia itself, not by somebody who works on the server */
const AUTOMATIC: SecurityEvent['kind'][] = [
  'password_link_sent',
  'second_step_abandoned',
];

/** Nobody is behind a login that does not exist */
const UNKNOWN_LOGIN = 'un identifiant inconnu';

export function describeEvent(event: SecurityEvent) {
  const { kind, person, actor, detail, address, userAgent } = event;
  const text = EVENTS[kind](person ? inside(person) : UNKNOWN_LOGIN, detail);
  if (actor && actor.id !== person?.id) return `${text}, par ${inside(actor)}`;
  const isFromServer =
    !actor && !address && !userAgent && !AUTOMATIC.includes(kind);
  return isFromServer ? `${text}, depuis le serveur` : text;
}

/** What a right shows or changes, about somebody or something */
const PARTS: Record<Action, string> = {
  'pupil.identity': 'le nom, la classe et les groupes',
  'pupil.record': 'les coordonnées',
  'pupil.guardians': 'les responsables',
  'person.update': 'la fiche',
  'family_account.manage': 'le compte',
  'staff.manage': 'le rôle',
  'log.read': 'le journal',
  'school.update': 'le nom ou le logo de l’établissement',
  'rights.adjust': 'les réglages des droits',
  'pupil.enrol': 'les inscriptions',
  'class.manage': 'les classes et les enseignements',
  'structure.view': 'l’année, les matières ou les salles',
  'import.run': 'les imports',
  'structure.manage': 'l’année, les matières ou les salles',
};

const LISTS: Partial<Record<Action, string>> = {
  'pupil.identity': 'la liste des classes et des groupes',
  'family_account.manage': 'la liste des personnes',
  'staff.manage': 'la liste du personnel',
  'pupil.enrol': 'la liste des élèves sans classe',
  'class.manage': 'la liste des enseignements ou des professeurs',
};

function describeTarget(access: Access) {
  const { action, targetKind, targetPerson, targetGroup, targetCourse } =
    access;
  const part = PARTS[action];
  if (targetKind === 'alerts') return 'les alertes de l’accueil';
  if (targetKind === 'import') return 'un import de fichiers';
  if (targetKind === 'list') return LISTS[action] ?? 'une liste';
  if (targetKind === 'course')
    return targetCourse
      ? `l’enseignement ${targetCourse}`
      : 'un enseignement supprimé';
  if (targetKind === 'group' && action === 'class.manage')
    return targetGroup
      ? `la classe ou le groupe ${targetGroup}`
      : 'une classe ou un groupe supprimé';
  if (targetKind === 'group')
    return `${part} des élèves ${targetGroup ? `de ${targetGroup}` : 'd’un groupe supprimé'}`;
  return targetPerson ? `${part} ${of(inside(targetPerson))}` : part;
}

/** "Jade Brun, au nom de Karim Picard, a consulté les coordonnées de Léa Martin" */
export function describeAccess(access: Access) {
  const { person, lentBy, isRefused, isChange } = access;
  const who = lentBy
    ? `${inside(person)}, au nom ${of(inside(lentBy))},`
    : inside(person);
  const verb = isChange ? 'a modifié' : 'a consulté';
  const did = isRefused ? 'n’a pas eu le droit d’ouvrir ou de modifier' : verb;
  return capitalised(`${who} ${did} ${describeTarget(access)}`);
}
