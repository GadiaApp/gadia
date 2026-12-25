import { inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';

/**
 * Secret of the link received by mail. It only stays in memory: neither the history nor the
 * storage of the browser keeps it.
 */
@Injectable({ providedIn: 'root' })
export class PasswordLink {
  /** Null when the page was opened without any link, or loaded again */
  readonly token = signal<string | null>(null);
}

/**
 * Takes the secret out of the address before the page is shown.
 */
export const passwordLinkGuard: CanActivateFn = ({ fragment }) => {
  if (!fragment) return true;
  const router = inject(Router);
  inject(PasswordLink).token.set(fragment);
  return new RedirectCommand(router.parseUrl('/nouveau-mot-de-passe'), {
    replaceUrl: true,
  });
};
