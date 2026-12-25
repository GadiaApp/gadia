import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {
  AeActions,
  AeBadge,
  AeBanner,
  AeButton,
  AeFooter,
  AeModal,
  AeSkeletonRows,
  AeToaster,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { ACTION_NAMES } from '@shared/actions';
import { formatPeriod, today } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { PageLayout } from '@shared/page-layout';
import { nameOf } from '@shared/person-name';

import { LoanForm } from './loan-form';

type Loan = Response<'delegations.index'>['given'][number];

/**
 * Rights lent to colleagues, and those they lend.
 */
@Component({
  selector: 'gadia-loans',
  imports: [
    AeActions,
    AeBadge,
    AeBanner,
    AeButton,
    AeFooter,
    AeModal,
    AeSkeletonRows,
    LoanForm,
    PageLayout,
  ],
  template: `
    <gadia-page-layout>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex flex-col gap-0.5">
          <h1 class="ae-pagehead__title">Prêts de droits</h1>
          <p class="ae-ui ae-muted">
            Un collègue peut agir en votre nom pendant quelques jours. Le
            journal garde vos deux noms.
          </p>
        </div>
        @if (loans()?.lendable?.length) {
          <button
            aeButton
            variant="primary"
            icon="key"
            (click)="lending.set(true)"
          >
            Prêter des droits
          </button>
        }
      </div>
      @if (problem()) {
        <ae-banner tone="danger">
          {{ problem() }}
          <button aeActions aeButton size="sm" (click)="load()">
            Réessayer
          </button>
        </ae-banner>
      }
      @if (loans(); as all) {
        @for (side of sides; track side.key) {
          <section
            class="flex flex-col gap-3"
            [attr.aria-labelledby]="side.key"
          >
            <h2 class="ae-heading" [id]="side.key">{{ side.heading }}</h2>
            <ul class="ae-card ae-card--flush gadia-rows">
              @for (loan of all[side.key]; track loan.id) {
                <li>
                  <div class="gadia-rows__text">
                    <p class="flex flex-wrap items-center gap-2">
                      <strong>{{ nameOf(loan.person) }}</strong>
                      @if (loan.from > day) {
                        <ae-badge tone="info">À venir</ae-badge>
                      }
                    </p>
                    <p class="ae-ui ae-muted">
                      {{ formatPeriod(loan.from, loan.until) }}
                    </p>
                    <ul class="ae-ui list-disc pl-5">
                      @for (action of loan.actions; track action) {
                        <li>{{ names[action] }}</li>
                      }
                    </ul>
                  </div>
                  @if (side.key === 'given') {
                    <button
                      aeButton
                      [attr.aria-label]="
                        'Reprendre les droits prêtés à ' + nameOf(loan.person)
                      "
                      (click)="ask(loan)"
                    >
                      Reprendre
                    </button>
                  }
                </li>
              } @empty {
                <li class="ae-muted">{{ side.empty }}</li>
              }
            </ul>
          </section>
        }
      } @else if (!problem()) {
        <ae-skeleton-rows [rows]="4" />
      }
    </gadia-page-layout>
    <ae-modal heading="Prêter des droits" [(open)]="lending">
      @if (lending()) {
        <gadia-loan-form
          [lendable]="loans()!.lendable"
          (saved)="lent()"
          (closed)="lending.set(false)"
        />
      }
    </ae-modal>
    <ae-modal heading="Reprendre vos droits" [(open)]="confirming">
      @if (asked(); as loan) {
        <p>
          {{ nameOf(loan.person) }} ne pourra plus agir en votre nom, dès
          maintenant.
        </p>
        @if (loan.actions.includes('family_account.manage')) {
          <p>
            Les codes d’activation créés grâce à ce prêt et pas encore utilisés
            ne marcheront plus. Il faudra donner de nouvelles feuilles.
          </p>
        }
      }
      <ng-container aeFooter>
        <button aeButton (click)="confirming.set(false)">Annuler</button>
        <button
          aeButton
          variant="danger"
          [loading]="sending()"
          (click)="takeBack()"
        >
          Reprendre les droits
        </button>
      </ng-container>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Loans {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  private readonly toaster = inject(AeToaster);

  protected readonly sides = [
    {
      key: 'given',
      heading: 'Vous prêtez',
      empty: 'Vous ne prêtez aucun droit.',
    },
    {
      key: 'received',
      heading: 'On vous prête',
      empty: 'Personne ne vous prête de droit.',
    },
  ] as const;
  protected readonly names = ACTION_NAMES;
  protected readonly nameOf = nameOf;
  protected readonly formatPeriod = formatPeriod;
  protected readonly day = today();

  /** Null until the first answer */
  protected readonly loans = signal<Response<'delegations.index'> | null>(null);
  protected readonly problem = signal('');
  protected readonly lending = signal(false);
  protected readonly asked = signal<Loan | null>(null);
  protected readonly confirming = signal(false);
  protected readonly sending = signal(false);

  constructor() {
    this.load();
  }

  protected load() {
    this.api.call('delegations.index').subscribe({
      next: (loans) => {
        this.problem.set('');
        this.loans.set(loans);
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected lent() {
    this.lending.set(false);
    this.toaster.show('Droits prêtés.', { tone: 'success' });
    this.load();
  }

  protected ask(loan: Loan) {
    this.asked.set(loan);
    this.confirming.set(true);
  }

  protected takeBack() {
    if (this.sending()) return;
    const params = { id: this.asked()!.id };
    this.sending.set(true);
    this.api.call('delegations.revoke', { params }).subscribe({
      next: () => {
        this.toaster.show('Droits repris.', { tone: 'success' });
        this.finish();
        this.load();
      },
      error: (failure: ApiFailure) => {
        this.finish();
        this.problem.set(describeFailure(failure));
      },
    });
  }

  private finish() {
    this.sending.set(false);
    this.confirming.set(false);
    this.focus('h1');
  }
}
