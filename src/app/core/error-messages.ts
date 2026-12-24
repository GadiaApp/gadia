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
  return TEXTS[failure.code] ?? UNKNOWN;
}

/**
 * Why a new password is refused, or null when it is for another reason.
 */
export function describePasswordProblem(failure: ApiFailure): string | null {
  if (failure.code !== 'E_WEAK_PASSWORD') return null;
  return PASSWORD_RULES[failure.fields[0]?.rule] ?? UNKNOWN;
}
