import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  AeBanner,
  AeButton,
  AeField,
  AeModal,
  AePassword,
} from '@gadia/aether-ui';

import { ApiFailure } from '@core/api-client';
import { describeFailure, WRONG_BACKUP_CODE } from '@core/error-messages';
import { Proof } from '@core/proof';

import { CodeInput } from './code-input';

/**
 * Window of Proof: a code for those who have a second step, the password for the others.
 */
@Component({
  selector: 'gadia-proof-dialog',
  imports: [
    AeBanner,
    AeButton,
    AeField,
    AeModal,
    AePassword,
    CodeInput,
    FormsModule,
  ],
  template: `
    <ae-modal
      heading="Confirmez que c’est vous"
      [open]="proof.needs() !== null"
      (openChange)="$event || proof.giveUp()"
    >
      @if (proof.needs(); as needs) {
        <form class="flex flex-col gap-5" novalidate (ngSubmit)="submit()">
          <p>Cette action est protégée.</p>
          @if (problem()) {
            <ae-banner tone="danger">{{ problem() }}</ae-banner>
          }
          @if (needs === 'password') {
            <ae-field label="Votre mot de passe" [error]="error()">
              <ae-password
                name="proof"
                autocomplete="current-password"
                [ngModel]="typed()"
                (ngModelChange)="typed.set($event)"
              />
            </ae-field>
          } @else {
            <ae-field
              [label]="isBackup() ? 'Code de secours' : 'Code à 6 chiffres'"
              [error]="error()"
            >
              <gadia-code-input
                [kind]="isBackup() ? 'printed' : 'digits'"
                [(value)]="typed"
              />
            </ae-field>
            <p>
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
          }
          <div class="flex flex-wrap justify-end gap-3">
            <button aeButton type="button" (click)="proof.giveUp()">
              Annuler
            </button>
            <button
              aeButton
              variant="primary"
              type="submit"
              [loading]="sending()"
            >
              Confirmer
            </button>
          </div>
        </form>
      }
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProofDialog {
  protected readonly proof = inject(Proof);
  protected readonly typed = signal('');
  protected readonly isBackup = signal(false);
  protected readonly sending = signal(false);
  protected readonly error = signal('');
  protected readonly problem = signal('');

  private readonly code = viewChild(CodeInput);
  private readonly password = viewChild(AePassword);
  private readonly field = computed(() => this.code() ?? this.password());

  constructor() {
    effect(() => {
      this.proof.needs();
      untracked(() => this.clear());
      this.isBackup.set(false);
    });
    effect(() => this.field()?.focus());
  }

  protected swap() {
    this.isBackup.update((isBackup) => !isBackup);
    this.clear();
    this.field()?.focus();
  }

  protected submit() {
    if (this.sending()) return;
    const typed = this.typed();
    const isPassword = this.proof.needs() === 'password';
    this.problem.set('');
    this.error.set(typed ? '' : 'Remplissez ce champ.');
    if (!typed) {
      this.field()?.focus();
      return;
    }
    this.sending.set(true);
    const body = isPassword ? { password: typed } : { code: typed };
    this.proof.give(body).subscribe({
      next: () => this.sending.set(false),
      error: (failure: ApiFailure) => this.fail(failure, isPassword),
    });
  }

  private fail(failure: ApiFailure, isPassword: boolean) {
    this.sending.set(false);
    if (failure.kind === 'refused') this.clear();
    if (failure.code === 'E_WRONG_CREDENTIALS' && isPassword)
      this.error.set('Ce mot de passe est incorrect.');
    else if (failure.code === 'E_WRONG_SECOND_STEP')
      this.error.set(
        this.isBackup() ? WRONG_BACKUP_CODE : describeFailure(failure),
      );
    else this.problem.set(describeFailure(failure));
    this.field()?.focus();
    if (failure.kind === 'unreachable') this.code()?.selectAll();
  }

  private clear() {
    this.code()?.clear();
    this.typed.set('');
    this.error.set('');
    this.problem.set('');
  }
}
