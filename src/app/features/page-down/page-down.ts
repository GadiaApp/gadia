import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeButton, AeLink } from '@gadia/aether-ui';

import { BrowserPage } from '@core/browser-page';
import { AuthLayout } from '@shared/auth-layout';

/**
 * Shown when the code of a page cannot be downloaded: the network is cut, or an update of the
 * server has replaced the files. Only a real page load finds the new ones.
 */
@Component({
  selector: 'gadia-page-down',
  imports: [AeButton, AeLink, AuthLayout, RouterLink],
  template: `
    <gadia-auth-layout heading="Page indisponible">
      <p>
        La page n’a pas pu être téléchargée. Votre connexion est peut-être
        coupée, ou Gadia vient d’être mis à jour. Réessayez.
      </p>
      <button aeButton block (click)="page.open(address())">Réessayer</button>
      <p below class="text-center">
        <a aeLink routerLink="/">Revenir à l’accueil</a>
      </p>
    </gadia-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageDown {
  readonly address = input.required<string>();
  protected readonly page = inject(BrowserPage);
}
