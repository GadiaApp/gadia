import { Injectable, computed, inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';

import { Session, SignedInAccount } from './session';

export type Action = SignedInAccount['actions'][number];

export const REFUSED_PAGE = '/acces-refuse';

/**
 * What the API lets the person do, lent rights included. It only decides what is shown: the
 * API refuses by itself what is not allowed.
 */
@Injectable({ providedIn: 'root' })
export class Abilities {
  private readonly session = inject(Session);
  private readonly actions = computed(
    () => new Set(this.session.account()?.actions),
  );

  /** Only those who work at the school lend and borrow rights */
  readonly canLend = computed(() => this.session.account()?.canLend ?? false);

  can(action: Action): boolean {
    return this.actions().has(action);
  }
}

/** Page that says so, while the address asked stays in the browser */
export const refuse = (router: Router) =>
  new RedirectCommand(router.parseUrl(REFUSED_PAGE), {
    skipLocationChange: true,
  });

/**
 * Opens a page to those who can do the action written in the data of its route.
 */
export const abilityGuard: CanActivateFn = ({ data }) =>
  inject(Abilities).can(data['action'] as Action) || refuse(inject(Router));

export const loanGuard: CanActivateFn = () =>
  inject(Abilities).canLend() || refuse(inject(Router));
