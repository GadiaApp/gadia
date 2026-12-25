import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AeBanner, AeButton, AeField, AeInput, AeLink } from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { School } from '@core/school';
import { AuthLayout } from '@shared/auth-layout';

/**
 * A link by mail for those who registered an address, when the school can send mail. The code
 * given by the school works for everybody. Nothing tells whether an account exists.
 */
@Component({
  selector: 'gadia-forgotten-password',
  imports: [
    AeBanner,
    AeButton,
    AeField,
    AeInput,
    AeLink,
    AuthLayout,
    ReactiveFormsModule,
    RouterLink,
  ],
  template: `
    <gadia-auth-layout heading="Mot de passe oublié">
      @if (school.identity()?.canSendMail) {
        <div role="status">
          @if (isSent()) {
            <ae-banner tone="info">
              Si une adresse est enregistrée depuis plus de 7 jours, un e-mail
              vient de partir. Regardez aussi dans les indésirables.
            </ae-banner>
          }
        </div>
        @if (problem()) {
          <ae-banner tone="danger">{{ problem() }}</ae-banner>
        }
        <p>
          Recevez un lien à l’adresse de récupération enregistrée dans « Mon
          compte ».
        </p>
        <form
          class="flex flex-col gap-5"
          novalidate
          (submit)="$event.preventDefault(); ask()"
        >
          <ae-field label="Identifiant" [error]="error()">
            <input
              #field
              aeInput
              type="text"
              autocomplete="username"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              [formControl]="login"
            />
          </ae-field>
          <button
            aeButton
            block
            variant="primary"
            type="submit"
            [loading]="sending()"
          >
            Recevoir un lien
          </button>
        </form>
        <h2 class="border-t border-border pt-5 font-bold">
          Sans adresse de récupération
        </h2>
      }
      <p>
        Votre établissement peut vous donner un nouveau code. Il vous permettra
        de choisir un autre mot de passe.
      </p>
      <ul class="flex list-disc flex-col gap-2 pl-5">
        <li>Élève ou responsable : adressez-vous à la vie scolaire.</li>
        <li>Personnel : adressez-vous à l’administrateur de Gadia.</li>
      </ul>
      <a
        aeButton
        block
        [variant]="school.identity()?.canSendMail ? 'secondary' : 'primary'"
        routerLink="/activation"
        >Utiliser mon code</a
      >
      <p below class="text-center">
        <a aeLink routerLink="/connexion">Revenir à la connexion</a>
      </p>
    </gadia-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgottenPassword {
  private readonly api = inject(ApiClient);
  protected readonly school = inject(School);

  protected readonly login = new FormControl('', { nonNullable: true });
  protected readonly sending = signal(false);
  protected readonly isSent = signal(false);
  protected readonly error = signal('');
  protected readonly problem = signal('');
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  protected ask() {
    const login = this.login.value.trim();
    this.error.set(login ? '' : 'Indiquez votre identifiant.');
    if (this.error()) this.field()?.nativeElement.focus();
    if (this.sending() || this.error()) return;

    this.sending.set(true);
    this.isSent.set(false);
    this.problem.set('');
    this.api.call('password_reset.ask', { body: { login } }).subscribe({
      next: () => {
        this.sending.set(false);
        this.isSent.set(true);
      },
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeFailure(failure));
      },
    });
  }
}
