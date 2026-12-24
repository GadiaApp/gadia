import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  AeBadge,
  AeBanner,
  AeButton,
  AeFooter,
  AeModal,
  AeToaster,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { CodeSheets } from '@core/code-sheets';
import { describeBlock, describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { PageSection } from '@shared/page-section';
import { stateOf } from '@shared/person-name';

type Change = 'code' | 'disable' | 'enable' | 'secondStep';

const CHANGES: Record<
  Change,
  { heading: string; text: string; button: string; done: string }
> = {
  code: {
    heading: 'Créer un nouveau code',
    text: 'Un code donné avant ne marchera plus. Le mot de passe actuel, s’il existe, marche encore tant que le nouveau code n’a pas servi.',
    button: 'Créer le code',
    done: '',
  },
  disable: {
    heading: 'Désactiver le compte',
    text: 'La personne sera déconnectée partout et ne pourra plus se connecter. Un code donné avant ne marchera plus.',
    button: 'Désactiver',
    done: 'Compte désactivé.',
  },
  enable: {
    heading: 'Réactiver le compte',
    text: 'La personne pourra de nouveau se connecter avec son mot de passe. Si elle n’en a jamais eu, créez-lui un code.',
    button: 'Réactiver',
    done: 'Compte réactivé.',
  },
  secondStep: {
    heading: 'Retirer la double authentification',
    text: 'À faire seulement si la personne a perdu son téléphone et ses codes de secours. Vérifiez bien que c’est elle : son mot de passe suffira ensuite.',
    button: 'Retirer',
    done: 'Double authentification retirée.',
  },
};

/**
 * What the school can do for the account of a person.
 */
@Component({
  selector: 'gadia-account-panel',
  imports: [AeBadge, AeBanner, AeButton, AeFooter, AeModal, PageSection],
  template: `
    <gadia-page-section
      heading="Compte"
      detail="Pour entrer dans Gadia. Personne d’autre ne connaît le mot de passe."
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      <p class="flex flex-wrap items-center gap-3">
        <ae-badge [tone]="state().tone">{{ state().label }}</ae-badge>
        @if (person().account; as account) {
          <span>Identifiant : <strong>{{ account.login }}</strong></span>
        }
      </p>
      @if (person().hasSecondStep) {
        <p>La double authentification est activée.</p>
      }
      @if (block(); as reason) {
        <p class="text-content-muted">{{ reason }}</p>
      } @else {
        <div class="flex flex-wrap gap-3">
          @for (change of possible(); track change) {
            <button
              aeButton
              [variant]="change === 'disable' ? 'danger-quiet' : 'secondary'"
              [loading]="sending() && asked() === change"
              (click)="ask(change)"
            >
              {{ texts[change].heading }}
            </button>
          }
        </div>
      }
    </gadia-page-section>
    <ae-modal [heading]="texts[asked()].heading" [(open)]="confirming">
      <p>{{ texts[asked()].text }}</p>
      <ng-container aeFooter>
        <button aeButton (click)="confirming.set(false)">Annuler</button>
        <button
          aeButton
          [variant]="asked() === 'disable' ? 'danger' : 'primary'"
          (click)="apply()"
        >
          {{ texts[asked()].button }}
        </button>
      </ng-container>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPanel {
  private readonly api = inject(ApiClient);
  private readonly codes = inject(CodeSheets);
  private readonly proof = inject(Proof);
  private readonly router = inject(Router);
  private readonly toaster = inject(AeToaster);

  readonly person = input.required<Response<'people.show'>>();
  readonly changed = output<void>();

  protected readonly texts = CHANGES;
  protected readonly state = computed(() => stateOf(this.person().account));
  protected readonly block = computed(() =>
    describeBlock(this.person().blocked.account),
  );
  protected readonly possible = computed<Change[]>(() => {
    const { account, hasSecondStep } = this.person();
    if (account?.status === 'disabled') return ['enable'];
    return [
      'code',
      ...(hasSecondStep ? (['secondStep'] as const) : []),
      ...(account ? (['disable'] as const) : []),
    ];
  });
  protected readonly asked = signal<Change>('code');
  protected readonly confirming = signal(false);
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  protected ask(change: Change) {
    if (this.sending()) return;
    this.asked.set(change);
    this.confirming.set(true);
  }

  protected apply() {
    this.confirming.set(false);
    const change = this.asked();
    if (change === 'code') {
      this.codes.prepare([this.person()]);
      this.router.navigateByUrl('/personnes/codes');
      return;
    }
    this.sending.set(true);
    this.problem.set('');
    this.proof.before(this.call(change)).subscribe({
      next: () => {
        this.toaster.show(CHANGES[change].done, { tone: 'success' });
        this.changed.emit();
      },
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeFailure(failure));
        this.changed.emit();
      },
      complete: () => this.sending.set(false),
    });
  }

  private call(change: Exclude<Change, 'code'>) {
    const params = { id: this.person().id };
    if (change === 'disable')
      return this.api.call('accounts.disable', { params });
    if (change === 'enable')
      return this.api.call('accounts.enable', { params });
    return this.api.call('accounts.remove_second_step', { params });
  }
}
