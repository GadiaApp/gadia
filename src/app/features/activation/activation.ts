import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeInput,
  AeLink,
  AePassword,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure, describePasswordProblem } from '@core/error-messages';
import { Session } from '@core/session';
import { AuthLayout } from '@shared/auth-layout';
import { injectFocus } from '@shared/focus';

const MAYBE_ACTIVE =
  'Votre compte est peut-être déjà activé. Essayez de vous connecter avec le mot de passe que vous venez de choisir.';

/**
 * First sign-in, or a forgotten password: the printed code, then a password. The code only
 * stays in memory, and the API accepts it with or without spaces, dashes and capitals.
 */
@Component({
  selector: 'gadia-activation',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeInput,
    AeLink,
    AePassword,
    AuthLayout,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './activation.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Activation {
  private readonly api = inject(ApiClient);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly focus = injectFocus();

  /** The answer of the last activation never came: the account may be active */
  private isAnswerLost = false;

  protected readonly identity = new FormGroup({
    login: new FormControl('', { nonNullable: true }),
    code: new FormControl('', { nonNullable: true }),
  });
  protected readonly choice = new FormGroup({
    password: new FormControl('', { nonNullable: true }),
    isShared: new FormControl(false, { nonNullable: true }),
  });

  /** Known once the code is accepted: the second step then begins */
  protected readonly firstName = signal<string | null>(null);
  protected readonly heading = computed(() =>
    this.firstName() === null
      ? 'Activer mon compte'
      : `Bonjour ${this.firstName()}`,
  );
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly loginError = signal('');
  protected readonly codeError = signal('');
  protected readonly passwordError = signal('');

  private readonly login = viewChild<ElementRef<HTMLInputElement>>('login');
  private readonly code = viewChild<ElementRef<HTMLInputElement>>('code');
  private readonly password = viewChild(AePassword);

  protected check() {
    const identity = this.identity.getRawValue();
    this.loginError.set(
      identity.login.trim() ? '' : 'Indiquez votre identifiant.',
    );
    this.codeError.set(identity.code.trim() ? '' : 'Indiquez votre code.');
    if (this.loginError()) this.login()?.nativeElement.focus();
    else if (this.codeError()) this.code()?.nativeElement.focus();
    if (this.sending() || this.loginError() || this.codeError()) return;

    this.start();
    this.api.call('activation.check', { body: identity }).subscribe({
      next: ({ firstName }) => {
        this.sending.set(false);
        this.go(firstName);
      },
      error: (failure: ApiFailure) => this.fail(failure),
    });
  }

  protected activate() {
    const choice = this.choice.getRawValue();
    this.passwordError.set(
      choice.password ? '' : 'Choisissez un mot de passe.',
    );
    if (this.passwordError()) this.password()?.focus();
    if (this.sending() || this.passwordError()) return;

    this.start();
    const input = { ...this.identity.getRawValue(), ...choice };
    this.session.activate(input).subscribe({
      next: () => this.router.navigateByUrl('/'),
      error: (failure: ApiFailure) => this.fail(failure),
    });
  }

  private start() {
    this.sending.set(true);
    this.problem.set('');
  }

  private fail(failure: ApiFailure) {
    this.sending.set(false);
    const weakness = describePasswordProblem(failure);
    if (weakness) {
      this.passwordError.set(weakness);
      this.password()?.focus();
      return;
    }
    const mayBeActive = this.isAnswerLost && failure.code === 'E_WRONG_CODE';
    this.problem.set(mayBeActive ? MAYBE_ACTIVE : describeFailure(failure));
    if (failure.kind === 'unreachable')
      this.isAnswerLost = this.firstName() !== null;
    if (failure.code !== 'E_WRONG_CODE') return;
    this.identity.controls.code.reset();
    if (this.firstName() === null) this.code()?.nativeElement.focus();
    else {
      this.choice.reset();
      this.go(null);
    }
  }

  /** The title says which step this is: it is read aloud at each change */
  private go(firstName: string | null) {
    this.isAnswerLost = false;
    this.firstName.set(firstName);
    this.focus('h1');
  }
}
