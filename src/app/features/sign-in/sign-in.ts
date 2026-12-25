import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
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

import { ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { readReturnAddress } from '@core/return-address';
import { School } from '@core/school';
import { Session } from '@core/session';
import { AuthLayout } from '@shared/auth-layout';

@Component({
  selector: 'gadia-sign-in',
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
  templateUrl: './sign-in.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignIn {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly school = inject(School);

  readonly returnAddress = input<string | undefined>(undefined, {
    alias: 'retour',
  });

  readonly expired = input<string | undefined>(undefined, {
    alias: 'expire',
  });

  protected readonly form = new FormGroup({
    login: new FormControl('', { nonNullable: true }),
    password: new FormControl('', { nonNullable: true }),
    isShared: new FormControl(false, { nonNullable: true }),
  });
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly loginError = signal('');
  protected readonly passwordError = signal('');

  private readonly login =
    viewChild.required<ElementRef<HTMLInputElement>>('login');
  private readonly password = viewChild.required(AePassword);

  protected submit() {
    if (this.sending() || !this.isComplete()) return;
    this.sending.set(true);
    this.problem.set('');
    this.session.signIn(this.form.getRawValue()).subscribe({
      next: () =>
        this.router.navigateByUrl(readReturnAddress(this.returnAddress())),
      error: (failure: ApiFailure) => this.fail(failure),
    });
  }

  private isComplete() {
    const { login, password } = this.form.getRawValue();
    this.loginError.set(login.trim() ? '' : 'Indiquez votre identifiant.');
    this.passwordError.set(password ? '' : 'Indiquez votre mot de passe.');
    if (this.loginError()) this.login().nativeElement.focus();
    else if (this.passwordError()) this.password().focus();
    return !this.loginError() && !this.passwordError();
  }

  /** After a cut, what was typed is still good */
  private fail(failure: ApiFailure) {
    this.sending.set(false);
    this.problem.set(describeFailure(failure));
    if (failure.kind === 'unreachable') return;
    this.form.controls.password.reset();
    this.password().focus();
  }
}
