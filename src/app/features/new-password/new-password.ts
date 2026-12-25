import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeLink,
  AePassword,
} from '@gadia/aether-ui';
import { Subscription } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure, describePasswordProblem } from '@core/error-messages';
import { PasswordLink } from '@core/password-link';
import { Session } from '@core/session';
import { AuthLayout } from '@shared/auth-layout';
import { injectFocus } from '@shared/focus';

const WITHOUT_LINK =
  'Ouvrez de nouveau le lien reçu par e-mail, ou demandez-en un autre.';
const EXPIRED =
  'Ce lien ne marche plus. Il sert une seule fois, pendant une heure.';
const MAYBE_CHANGED =
  'Votre mot de passe est peut-être déjà changé. Essayez de vous connecter avec le nouveau.';

/**
 * Another password, chosen with the link received by mail. The code of the phone is still
 * asked afterwards.
 */
@Component({
  selector: 'gadia-new-password',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeLink,
    AePassword,
    AuthLayout,
    ReactiveFormsModule,
    RouterLink,
  ],
  template: `
    <gadia-auth-layout heading="Nouveau mot de passe">
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      @if (login()) {
        <p>
          Choisissez le mot de passe du compte
          <strong class="ae-strong break-words">{{ login() }}</strong>. Ses
          autres appareils seront déconnectés.
        </p>
        <form
          class="flex flex-col gap-5"
          novalidate
          [formGroup]="form"
          (ngSubmit)="submit()"
        >
          <input hidden type="text" autocomplete="username" [value]="login()" />
          <ae-field
            label="Nouveau mot de passe"
            help="12 caractères au moins. Une phrase courte convient très bien."
            [error]="error()"
          >
            <ae-password
              autocomplete="new-password"
              formControlName="password"
            />
          </ae-field>
          <ae-checkbox
            label="Ordinateur partagé"
            hint="Vous serez déconnecté après une heure sans activité."
            formControlName="isShared"
          />
          <button
            aeButton
            variant="primary"
            block
            type="submit"
            [loading]="sending()"
          >
            Changer le mot de passe
          </button>
        </form>
      } @else if (link.token()) {
        @if (problem()) {
          <button
            aeButton
            block
            variant="primary"
            type="button"
            (click)="check()"
          >
            Réessayer
          </button>
        } @else {
          <p role="status">Vérification du lien…</p>
        }
      } @else {
        @if (!problem()) {
          <p>{{ withoutLink }}</p>
        }
        <a aeButton block variant="primary" routerLink="/mot-de-passe-oublie"
          >Demander un autre lien</a
        >
      }
      <p below class="text-center">
        <a aeLink routerLink="/connexion">Revenir à la connexion</a>
      </p>
    </gadia-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewPassword {
  private readonly api = inject(ApiClient);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly focus = injectFocus();
  protected readonly link = inject(PasswordLink);

  /** Of the account that the link opens, once the link is checked */
  protected readonly login = signal('');
  private checking?: Subscription;

  /** The answer of the last change never came: it may have been made */
  private isAnswerLost = false;

  protected readonly withoutLink = WITHOUT_LINK;
  protected readonly form = new FormGroup({
    password: new FormControl('', { nonNullable: true }),
    isShared: new FormControl(false, { nonNullable: true }),
  });
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly error = signal('');
  private readonly password = viewChild(AePassword);

  constructor() {
    effect(() => {
      if (!this.link.token()) return;
      this.isAnswerLost = false;
      untracked(() => this.check());
    });
    inject(DestroyRef).onDestroy(() => {
      this.checking?.unsubscribe();
      this.link.token.set(null);
    });
  }

  /** Tells whose account it is: a link sent by somebody else must not pass for one's own */
  protected check() {
    const token = this.link.token();
    if (!token) return;
    this.login.set('');
    this.problem.set('');
    this.checking?.unsubscribe();
    this.checking = this.api
      .call('password_reset.check', { body: { token } })
      .subscribe({
        next: ({ login }) => this.login.set(login),
        error: (failure: ApiFailure) => this.fail(failure),
      });
  }

  protected submit() {
    const token = this.link.token();
    const choice = this.form.getRawValue();
    this.error.set(choice.password ? '' : 'Choisissez un mot de passe.');
    if (this.error()) this.password()?.focus();
    if (this.sending() || this.error() || !token) return;

    this.sending.set(true);
    this.problem.set('');
    this.session.resetPassword({ token, ...choice }).subscribe({
      next: () => this.router.navigateByUrl('/'),
      error: (failure: ApiFailure) => {
        this.fail(failure);
        if (failure.kind === 'unreachable') this.isAnswerLost = true;
      },
    });
  }

  private fail(failure: ApiFailure) {
    this.sending.set(false);
    const weakness = describePasswordProblem(failure);
    if (weakness) {
      this.error.set(weakness);
      this.password()?.focus();
    } else if (failure.code === 'E_WRONG_LINK') {
      this.problem.set(this.isAnswerLost ? MAYBE_CHANGED : EXPIRED);
      this.login.set('');
      this.link.token.set(null);
      this.focus('h1');
    } else this.problem.set(describeFailure(failure));
  }
}
