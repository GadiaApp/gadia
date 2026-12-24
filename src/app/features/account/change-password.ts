import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AeBanner, AeButton, AeField, AePassword } from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure, describePasswordProblem } from '@core/error-messages';
import { Session } from '@core/session';
import { PageSection } from '@shared/page-section';

const WRONG = 'Ce mot de passe est incorrect.';
const MAYBE_CHANGED =
  'Ce mot de passe est incorrect. Il a peut-être déjà été changé\u00a0: essayez avec le nouveau.';

@Component({
  selector: 'gadia-change-password',
  imports: [
    AeBanner,
    AeButton,
    PageSection,
    AeField,
    AePassword,
    ReactiveFormsModule,
  ],
  template: `
    <gadia-page-section
      heading="Mot de passe"
      detail="Vos autres appareils seront déconnectés si vous le changez."
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      } @else if (done()) {
        <ae-banner tone="success">
          Mot de passe changé. Vos autres appareils ont été déconnectés.
        </ae-banner>
      }
      <form
        class="flex max-w-[28rem] flex-col gap-5"
        novalidate
        [formGroup]="form"
        (ngSubmit)="submit()"
      >
        <input hidden type="text" autocomplete="username" [value]="login()" />
        <ae-field label="Mot de passe actuel" [error]="currentError()">
          <ae-password
            autocomplete="current-password"
            formControlName="currentPassword"
          />
        </ae-field>
        <ae-field
          label="Nouveau mot de passe"
          help="12 caractères au moins. Une phrase courte convient très bien."
          [error]="newError()"
        >
          <ae-password
            autocomplete="new-password"
            formControlName="newPassword"
          />
        </ae-field>
        <div>
          <button
            aeButton
            variant="primary"
            type="submit"
            [loading]="sending()"
          >
            Changer le mot de passe
          </button>
        </div>
      </form>
    </gadia-page-section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePassword {
  private readonly api = inject(ApiClient);
  private readonly session = inject(Session);
  readonly changed = output<void>();

  protected readonly login = computed(
    () => this.session.account()?.login ?? '',
  );
  protected readonly form = new FormGroup({
    currentPassword: new FormControl('', { nonNullable: true }),
    newPassword: new FormControl('', { nonNullable: true }),
  });
  protected readonly sending = signal(false);
  protected readonly done = signal(false);
  protected readonly problem = signal('');
  protected readonly currentError = signal('');
  protected readonly newError = signal('');
  /** The answer of the last change never came: it may have been made */
  private isAnswerLost = false;
  private readonly passwords = viewChildren(AePassword);

  protected submit() {
    if (this.sending()) return;
    const body = this.form.getRawValue();
    this.done.set(false);
    this.problem.set('');
    this.showErrors(
      body.currentPassword ? '' : 'Indiquez votre mot de passe actuel.',
      body.newPassword ? '' : 'Choisissez un nouveau mot de passe.',
    );
    if (this.currentError() || this.newError()) return;

    this.sending.set(true);
    this.api.call('my_account.change_password', { body }).subscribe({
      next: () => {
        this.sending.set(false);
        this.isAnswerLost = false;
        this.form.reset();
        this.done.set(true);
        this.changed.emit();
      },
      error: (failure: ApiFailure) => this.fail(failure),
    });
  }

  /** A wrong current password is not the end of the session: the person stays here */
  private fail(failure: ApiFailure) {
    this.sending.set(false);
    const weakness = describePasswordProblem(failure);
    if (weakness) this.showErrors('', weakness);
    else if (failure.code === 'E_WRONG_CREDENTIALS')
      this.showErrors(this.isAnswerLost ? MAYBE_CHANGED : WRONG, '');
    else this.problem.set(describeFailure(failure));
    if (failure.kind === 'unreachable') this.isAnswerLost = true;
  }

  private showErrors(current: string, next: string) {
    this.currentError.set(current);
    this.newError.set(next);
    const [first, second] = this.passwords();
    if (current) first.focus();
    else if (next) second.focus();
  }
}
