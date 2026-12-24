import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { AeButton } from '@gadia/aether-ui';

import { BrowserPage } from '@core/browser-page';
import { AuthLayout } from '@shared/auth-layout';

/**
 * Shown when the code of a page cannot be downloaded: the network is cut, or an update of the
 * server has replaced the files. Only a real page load finds the new ones.
 */
@Component({
  selector: 'gadia-page-down',
  imports: [AeButton, AuthLayout],
  template: `
    <gadia-auth-layout heading="Page indisponible">
      <p>
        La page n’a pas pu être téléchargée. Vérifiez votre connexion, puis
        réessayez.
      </p>
      <button aeButton block (click)="page.open(address())">Réessayer</button>
    </gadia-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageDown {
  readonly address = input.required<string>();
  protected readonly page = inject(BrowserPage);
}
