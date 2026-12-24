import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { AeBanner, AeButton, AeField } from '@gadia/aether-ui';

import { ApiFailure } from '@core/api-client';
import { describeFailure, WRONG_BACKUP_CODE } from '@core/error-messages';
import { readReturnAddress } from '@core/return-address';
import { Session } from '@core/session';
import { AuthLayout } from '@shared/auth-layout';
import { CodeInput } from '@shared/code-input';

/**
 * Asks for the code after the password. The name of the person is not known here: the
 * password may be stolen.
 */
@Component({
  selector: 'gadia-second-step',
  imports: [AeBanner, AeButton, AeField, AuthLayout, CodeInput],
  template: `
    <gadia-auth-layout heading="Vérification">
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      <p>
        {{
          isBackup()
            ? 'Recopiez un des codes de secours que vous avez gardés. Chacun sert une seule fois.'
            : 'Ouvrez votre application d’authentification et recopiez le code de Gadia. Vous avez dix minutes.'
        }}
      </p>
      <form
        class="flex flex-col gap-5"
        novalidate
        (submit)="$event.preventDefault(); submit()"
      >
        <ae-field
          [label]="isBackup() ? 'Code de secours' : 'Code à 6 chiffres'"
          [help]="
            isBackup()
              ? undefined
              : 'La vérification se lance au sixième chiffre.'
          "
          [error]="error()"
        >
          <gadia-code-input
            [kind]="isBackup() ? 'printed' : 'digits'"
            [(value)]="code"
            (filled)="isBackup() || submit()"
          />
        </ae-field>
        <button
          aeButton
          variant="primary"
          block
          type="submit"
          [loading]="sending()"
        >
          Vérifier
        </button>
      </form>
      <p class="text-center">
        <button
          class="ae-link gadia-text-button"
          type="button"
          (click)="swap()"
        >
          {{
            isBackup()
              ? 'Utiliser l’application'
              : 'Utiliser un code de secours'
          }}
        </button>
      </p>
      <p below class="text-center">
        <button
          class="ae-link gadia-text-button"
          type="button"
          (click)="leave()"
        >
          Revenir à la connexion
        </button>
      </p>
      <p below class="text-center text-content-muted">
        Plus de téléphone ni de code de secours ? Demandez à votre établissement
        de retirer cette vérification.
      </p>
    </gadia-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecondStep {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  readonly returnAddress = input<string | undefined>(undefined, {
    alias: 'retour',
  });

  protected readonly code = signal('');
  protected readonly isBackup = signal(false);
  protected readonly sending = signal(false);
  protected readonly error = signal('');
  protected readonly problem = signal('');
  private readonly field = viewChild.required(CodeInput);

  protected swap() {
    this.isBackup.update((isBackup) => !isBackup);
    this.error.set('');
    this.field().clear();
    this.field().focus();
  }

  protected submit() {
    if (this.sending()) return;
    this.problem.set('');
    this.error.set(this.code() ? '' : 'Indiquez le code.');
    if (this.error()) {
      this.field().focus();
      return;
    }
    this.sending.set(true);
    this.session.enterCode(this.code()).subscribe({
      next: () =>
        this.router.navigateByUrl(readReturnAddress(this.returnAddress())),
      error: (failure: ApiFailure) => this.fail(failure),
    });
  }

  protected leave() {
    this.session.signOut().subscribe({
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  /** After a cut, what was typed may still be good */
  private fail(failure: ApiFailure) {
    this.sending.set(false);
    if (failure.code === 'E_WRONG_SECOND_STEP')
      this.error.set(
        this.isBackup() ? WRONG_BACKUP_CODE : describeFailure(failure),
      );
    else this.problem.set(describeFailure(failure));
    if (failure.kind === 'refused') this.field().clear();
    this.field().focus();
    if (failure.kind === 'unreachable') this.field().selectAll();
  }
}
