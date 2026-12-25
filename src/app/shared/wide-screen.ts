import { DestroyRef, inject, signal } from '@angular/core';

/**
 * Whether a table fits on the screen. Follows the window.
 */
export function isWideScreen() {
  const query = matchMedia('(min-width: 48rem)');
  const isWide = signal(query.matches);
  const follow = () => isWide.set(query.matches);
  query.addEventListener('change', follow);
  inject(DestroyRef).onDestroy(() =>
    query.removeEventListener('change', follow),
  );
  return isWide.asReadonly();
}
