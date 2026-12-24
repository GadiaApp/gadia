import { inject, Injectable, signal } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AeToaster } from '@gadia/aether-ui';

import { BrowserPage } from './browser-page';

/**
 * Knows whether backup codes are being made or shown. They cannot be shown again: the person
 * says that they are kept before leaving the page.
 */
@Injectable({ providedIn: 'root' })
export class KeptCodes {
  /** True until the person has kept the codes */
  readonly areAwaited = signal(false);

  constructor() {
    inject(BrowserPage).confirmLeaving(() => this.areAwaited());
  }
}

export const keptCodesGuard: CanDeactivateFn<unknown> = () => {
  if (!inject(KeptCodes).areAwaited()) return true;
  inject(AeToaster).show('Gardez d’abord vos codes de secours.', {
    tone: 'danger',
  });
  return false;
};
