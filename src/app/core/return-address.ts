export const RETURN_KEY = 'retour';

/**
 * Page asked before signing in. Anybody can write this address in a link: only a path of this
 * application is followed, and never one made for those who are signed out.
 */
export function readReturnAddress(value: string | null | undefined): string {
  const isEntrance =
    /^\/(connexion|activation|mot-de-passe-oublie)([/?#]|$)/.test(value ?? '');
  const isInside = /^\/(?![/\\])[^\\\p{Cc}]*$/u.test(value ?? '');
  return value && isInside && !isEntrance ? value : '/';
}
