import { ApiFailure } from './api-client';

const UNKNOWN = 'Une erreur est survenue. Réessayez.';
const UNREACHABLE =
  'Gadia ne répond pas. Vérifiez votre connexion, puis réessayez.';

const TEXTS: Record<string, string> = {
  E_WRONG_CREDENTIALS: 'Identifiant ou mot de passe incorrect.',
  E_WRONG_CODE:
    'Identifiant ou code incorrect. Si le code a expiré, demandez-en un autre.',
  E_WRONG_SECOND_STEP:
    'Ce code est incorrect ou a déjà servi. Attendez le suivant.',
  E_WRONG_EMAIL_CODE:
    'Ce code est incorrect ou a expiré. Vérifiez-le, ou demandez-en un autre.',
  E_MAIL_UNSET: 'Votre établissement n’envoie plus d’e-mails pour le moment.',
  E_MFA_MISSING: 'La double authentification n’est pas activée.',
  E_RIGHT_MISSING:
    'Vous n’avez plus ce droit. Le menu montre ce que vous pouvez faire.',
  E_PERSON_NOT_FOUND: 'Cette personne n’existe pas, ou vous ne la voyez plus.',
  E_GROUP_NOT_FOUND: 'Cette classe n’existe pas, ou vous ne la voyez plus.',
  E_STAFF_ACCOUNT:
    'Seul un administrateur gère les comptes de ceux qui travaillent ici.',
  E_OUT_OF_SCOPE:
    'Ce compte montre aussi un élève que vous ne suivez pas. Demandez à la direction.',
  E_OWN_FAMILY:
    'C’est vous ou votre famille : demandez à un collègue de le faire.',
  E_ACCOUNT_DISABLED:
    'Ce compte est désactivé. Réactivez-le avant de créer un code.',
  E_ACCOUNT_NOT_FOUND: 'Cette personne n’a pas de compte.',
  E_PUPIL_NOT_FOUND: 'Cet élève n’existe pas, ou vous ne le voyez plus.',
  E_LAST_ADMIN:
    'C’est le dernier administrateur : nommez-en un autre avant de continuer.',
  E_LINK_OVERLAP:
    'Cette personne est déjà responsable, ou un changement est déjà prévu plus tard.',
  E_LINK_NOT_FOUND: 'Cette personne n’est plus responsable de cet élève.',
  E_LINK_SELF: 'Un élève ne peut pas être son propre responsable.',
  E_LINK_DATES: 'Cette date est déjà passée.',
  E_BIRTH_DATE: 'Seul un élève a une date de naissance.',
  E_NATIONAL_NUMBER_TAKEN:
    'Un autre élève a déjà cet INE. Vérifiez le numéro, ou cherchez une fiche en double.',
  E_BIRTH_DATE_INVALID: 'La date de naissance doit être passée.',
  E_PUPIL_ELSEWHERE:
    'Un élève que vous ne suivez pas porte déjà ce nom. Demandez à la direction de vérifier, puis de l’ajouter.',
  E_PERSON_CHOICE: 'Choisissez une personne, ou créez-en une nouvelle.',
  E_ROLE_LEVELS: 'Seule la vie scolaire peut être limitée à des niveaux.',
  E_RIGHT_NOT_OWNED:
    'Vous n’aurez pas ce droit à cette date : vous ne pouvez pas le prêter.',
  E_RIGHT_NOT_LENDABLE: 'Ce droit ne se prête pas.',
  E_BORROWER_REFUSED:
    'Cette personne ne travaillera pas ici à cette date. Choisissez un collègue.',
  E_LOAN_EXISTS:
    'Vous prêtez déjà un de ces droits à cette personne pendant ces dates.',
  E_DELEGATION_NOT_FOUND: 'Ce prêt est déjà terminé.',
  E_IMAGE_KIND: 'Ce fichier n’est pas une image PNG, JPEG ou WebP.',
  E_IMAGE_SIZE: 'Cette image est trop lourde : 1 Mo au plus.',
  E_SETTING_NOT_FOUND: 'Ce réglage n’existe plus. Rechargez la page.',
  E_SITE_REQUIRED:
    'Votre établissement a plusieurs sites : choisissez celui de la salle.',
  E_NAME_TAKEN: 'Ce nom est déjà pris.',
  E_CODE_TAKEN: 'Une autre matière a déjà ce code national.',
  E_CHANGED_MEANWHILE:
    'Quelqu’un vient de changer ces informations. Rechargez la page.',
  E_IN_USE:
    'Des élèves, des enseignements ou l’historique s’en servent encore.',
  E_YEARS_OVERLAP:
    'Une autre année scolaire couvre déjà une partie de ces dates.',
  E_TERMS_OVERLAP: 'Deux périodes se chevauchent. Corrigez leurs dates.',
  E_OFFICIAL_CALENDAR_UNREACHABLE:
    'Le calendrier officiel ne répond pas. Réessayez plus tard, ou ajoutez les dates vous-même.',
  E_YEAR_OVER: 'Cette année est terminée : plus rien ne peut y changer.',
  E_OUT_OF_YEAR: 'Cette date est en dehors de l’année scolaire.',
  E_INVALID_PERIOD: 'Le dernier jour est avant le premier.',
  E_REFERENCE_NOT_FOUND:
    'Un des éléments choisis n’existe plus. Rechargez la page.',
  E_STRUCTURE_NOT_FOUND: 'Cet élément n’existe plus. Rechargez la page.',
  E_TEACHER_REFUSED:
    'Une de ces personnes ne peut pas enseigner ici. Choisissez quelqu’un d’autre.',
  E_TEACHING_OVERLAP: 'La même personne apparaît deux fois aux mêmes dates.',
  E_LASTING_GAIN:
    'Un droit prêté ne permet pas ce changement : vous garderiez l’accès à des élèves après le prêt.',
  E_LAST_ENROLMENT:
    'Cet élève n’aurait plus ni classe ni groupe. Inscrivez-le d’abord ailleurs.',
  E_DEPARTURE_AHEAD:
    'Le départ de cet élève est prévu. Annulez-le avant de lui donner une classe.',
  E_WRONG_ORIGIN:
    'Gadia est ouvert à une adresse inhabituelle. Utilisez l’adresse donnée par votre établissement.',
};

export const WRONG_BACKUP_CODE =
  'Ce code de secours est incorrect ou a déjà servi. Vérifiez-le, ou utilisez-en un autre.';

const PASSWORD_RULES: Record<string, string> = {
  too_short: 'Ce mot de passe est trop court. Il faut 12 caractères au moins.',
  too_long: 'Ce mot de passe est trop long. Il faut 128 caractères au plus.',
  too_common: 'Ce mot de passe est trop courant. Choisissez-en un autre.',
  contains_name:
    'Ce mot de passe contient votre nom ou votre identifiant. Choisissez-en un autre.',
};

const FIELD_NAMES: Record<string, string> = {
  firstName: 'prénom',
  lastName: 'nom de famille',
  usageName: 'nom d’usage',
  birthDate: 'date de naissance',
  nationalNumber: 'INE, 10 chiffres ou lettres puis une lettre',
  birthPlace: 'lieu de naissance',
  staffNumber: 'NUMEN, 13 chiffres ou lettres',
  contactEmail: 'adresse e-mail',
  phone: 'téléphone',
  postalAddress: 'adresse postale',
  from: 'date',
  until: 'dernier jour',
  on: 'date',
  name: 'nom',
  startsOn: 'premier jour',
  endsOn: 'dernier jour',
};

/** The path of a field can start with the object that holds it: "person.phone" */
function describeFields({ fields }: ApiFailure) {
  const names = fields.map(
    ({ field }) => FIELD_NAMES[field.split('.').at(-1)!],
  );
  const known = [...new Set(names.filter(Boolean))];
  return known.length ? `À corriger : ${known.join(', ')}.` : UNKNOWN;
}

const describeWait = (seconds: number) => {
  const minutes = Math.ceil(seconds / 60);
  const [count, unit] =
    minutes > 60 ? [Math.ceil(minutes / 60), 'heure'] : [minutes, 'minute'];
  return `${count}\u00a0${unit}${count > 1 ? 's' : ''}`;
};

/**
 * What happened and what to do, in French. The messages of the API are for developers.
 */
export function describeFailure(failure: ApiFailure): string {
  if (failure.kind === 'unreachable') return UNREACHABLE;
  if (failure.retryAfter !== null)
    return `Trop de tentatives. Réessayez dans ${describeWait(failure.retryAfter)}.`;
  if (failure.code === 'VALIDATION_ERROR') return describeFields(failure);
  return TEXTS[failure.code] ?? UNKNOWN;
}

/**
 * Why the API would refuse a change, before it is tried. Null when it is allowed.
 */
export function describeBlock(code: string | null): string | null {
  if (code === null) return null;
  if (code === 'E_RIGHT_MISSING') return 'Vous n’avez pas ce droit.';
  return TEXTS[code] ?? UNKNOWN;
}

/**
 * Why a new password is refused, or null when it is for another reason.
 */
export function describePasswordProblem(failure: ApiFailure): string | null {
  if (failure.code !== 'E_WEAK_PASSWORD') return null;
  return PASSWORD_RULES[failure.fields[0]?.rule] ?? UNKNOWN;
}
