import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeButton } from '@gadia/aether-ui';

import { AuthLayout } from '@shared/auth-layout';

@Component({
  selector: 'gadia-not-found',
  imports: [AeButton, AuthLayout, RouterLink],
  template: `
    <gadia-auth-layout heading="Page introuvable">
      <p>Cette adresse n’existe pas, ou n’existe plus.</p>
      <a aeButton block routerLink="/">Revenir à l’accueil</a>
    </gadia-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFound {}
