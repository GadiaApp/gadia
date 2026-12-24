import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeCard,
  AeSkeletonRows,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { formatMoment } from '@shared/dates';

import { describeDevice } from './device-name';

type Event = Response<'my_account.list_events'>['events'][number];

/**
 * A kind added to the API does not compile until it has a text here.
 */
export const EVENT_NAMES: Record<Event['kind'], string> = {
  signed_in: 'Connexion',
  sign_in_failed: 'Connexion refusée',
  sign_in_blocked: 'Connexion bloquée après trop de tentatives',
  signed_out: 'Déconnexion',
  code_issued: 'Code d’activation créé',
  code_refused: 'Code d’activation refusé',
  activated: 'Compte activé',
  account_disabled: 'Compte désactivé',
  account_enabled: 'Compte réactivé',
  confidentiality_changed: 'Confidentialité de la fiche modifiée',
  guardian_access_changed: 'Accès d’un responsable modifié',
  role_given: 'Rôle attribué',
  role_ended: 'Rôle retiré',
  password_changed: 'Mot de passe changé',
  password_refused: 'Mot de passe actuel refusé',
  sessions_closed: 'Appareils déconnectés',
  right_lent: 'Droit prêté',
  right_returned: 'Droit rendu',
  setting_changed: 'Réglage modifié',
};

@Component({
  selector: 'gadia-activity',
  imports: [AeActions, AeBanner, AeButton, AeCard, AeSkeletonRows],
  template: `
    <ae-card heading="Activité récente">
      @if (events(); as list) {
        <ul class="flex flex-col">
          @for (event of list; track event.id) {
            <li class="flex flex-col gap-1 border-t border-border py-3">
              <span>
                <strong>{{ names[event.kind] }}</strong>
                @if (event.isByOther) {
                  par l’établissement
                }
              </span>
              <span class="text-small text-content-muted">
                {{ formatMoment(event.createdAt) }}
                @if (!event.isByOther && event.userAgent) {
                  – {{ describeDevice(event.userAgent) }}
                }
              </span>
            </li>
          } @empty {
            <li>Aucune activité.</li>
          }
        </ul>
      } @else if (!problem()) {
        <ae-skeleton-rows [rows]="4" />
      }
      @if (problem()) {
        <ae-banner tone="danger">
          {{ problem() }}
          <button aeActions aeButton size="sm" (click)="load(next())">
            Réessayer
          </button>
        </ae-banner>
      } @else if (next()) {
        <div>
          <button aeButton [loading]="loading()" (click)="load(next())">
            Voir la suite
          </button>
        </div>
      }
    </ae-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Activity {
  private readonly api = inject(ApiClient);
  readonly version = input(0);

  /** Null until the first answer */
  protected readonly events = signal<Event[] | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly problem = signal('');
  protected readonly names = EVENT_NAMES;
  protected readonly describeDevice = describeDevice;
  protected readonly formatMoment = formatMoment;

  constructor() {
    effect(() => {
      this.version();
      this.load(null);
    });
  }

  protected load(before: string | null) {
    this.loading.set(true);
    this.api.call('my_account.list_events', { query: { before } }).subscribe({
      next: ({ events, next }) => {
        this.loading.set(false);
        this.problem.set('');
        const known = before ? (this.events() ?? []) : [];
        this.events.set([...known, ...events]);
        this.next.set(next);
      },
      error: (failure: ApiFailure) => {
        this.loading.set(false);
        this.problem.set(describeFailure(failure));
      },
    });
  }
}
