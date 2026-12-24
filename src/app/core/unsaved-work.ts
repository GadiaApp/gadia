import { inject, Injectable, signal } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

import { Abilities, Action } from './abilities';
import { BrowserPage } from './browser-page';

/**
 * Knows whether something was typed and not saved on the page.
 */
@Injectable({ providedIn: 'root' })
export class UnsavedWork {
  readonly exists = signal(false);

  constructor() {
    inject(BrowserPage).confirmLeaving(() => this.exists());
  }
}

/** Somebody who lost the right to the page leaves it without any question */
export const unsavedGuard: CanDeactivateFn<unknown> = (_page, { data }) => {
  const work = inject(UnsavedWork);
  const canLeave =
    !work.exists() ||
    !inject(Abilities).can(data['action'] as Action) ||
    inject(BrowserPage).ask(
      'Quitter sans enregistrer ce que vous avez saisi ?',
    );
  if (canLeave) work.exists.set(false);
  return canLeave;
};
