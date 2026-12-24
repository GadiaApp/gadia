import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeButton, AeLink } from '@gadia/aether-ui';

import { AuthLayout } from '@shared/auth-layout';

/**
 * Only the school can give a new code for now.
 */
@Component({
  selector: 'gadia-forgotten-password',
  imports: [AeButton, AeLink, AuthLayout, RouterLink],
  template: `
    <gadia-auth-layout heading="Mot de passe oublié">
      <p>
        Votre établissement peut vous donner un nouveau code. Il vous permettra
        de choisir un autre mot de passe.
      </p>
      <ul class="flex list-disc flex-col gap-2 pl-5">
        <li>Élève ou responsable : adressez-vous à la vie scolaire.</li>
        <li>Personnel : adressez-vous à l’administrateur de Gadia.</li>
      </ul>
      <a aeButton block variant="primary" routerLink="/activation"
        >Utiliser mon code</a
      >
      <p below class="text-center">
        <a aeLink routerLink="/connexion">Revenir à la connexion</a>
      </p>
    </gadia-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgottenPassword {}
