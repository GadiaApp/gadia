export const RETURN_KEY = 'retour';

/** The code was awaited for too long */
export const EXPIRED_KEY = 'expire';

/**
 * Page asked before signing in. Anybody can write this address in a link: only a path of this
 * application is followed, and never one made for those who are signed out.
 */
export function readReturnAddress(value: string | null | undefined): string {
  const isEntrance =
    /^\/(connexion|activation|mot-de-passe-oublie|verification|double-authentification)([/?#]|$)/.test(
      value ?? '',
    );
  const isInside = /^\/(?![/\\])[^\\\p{Cc}]*$/u.test(value ?? '');
  return value && isInside && !isEntrance ? value : '/';
}

/**
 * Page to come back to when the session ends on this one. An entrance page keeps the address
 * that it was given.
 */
export function returnAddressFrom(url: string): string {
  const [, search = ''] = url.split('?');
  const given = new URLSearchParams(search).get(RETURN_KEY);
  const own = readReturnAddress(url);
  return own === '/' ? readReturnAddress(given) : own;
}
