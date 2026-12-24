import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeButton } from '@gadia/aether-ui';

import { PageLayout } from '@shared/page-layout';

@Component({
  selector: 'gadia-refused',
  imports: [AeButton, PageLayout, RouterLink],
  template: `
    <gadia-page-layout>
      <h1 class="font-display text-title font-bold">Accès refusé</h1>
      <p>
        Vous n’avez pas le droit d’ouvrir cette page. Si vous en avez besoin,
        demandez-le à votre établissement.
      </p>
      <div><a aeButton routerLink="/">Revenir à l’accueil</a></div>
    </gadia-page-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Refused {}
