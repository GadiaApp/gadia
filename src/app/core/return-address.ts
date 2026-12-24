export const RETURN_KEY = 'retour';

/**
 * Page asked before signing in. Anybody can write this address in a link: only a path of this
 * application is followed.
 */
export function readReturnAddress(value: string | null | undefined): string {
  const isInside = /^\/(?![/\\])[^\\\p{Cc}]*$/u.test(value ?? '');
  return value && isInside ? value : '/';
}
