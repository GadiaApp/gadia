import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeSkeletonRows,
} from '@gadia/aether-ui';

import { Subscription } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { formatMoment } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { PageSection } from '@shared/page-section';

import { describeDevice } from './device-name';

type Event = Response<'my_account.list_events'>['events'][number];

/**
 * A kind added to the API does not compile until it has a text here.
 */
export const EVENT_NAMES: Record<Event['kind'], string> = {
  signed_in: 'Connexion',
  sign_in_failed: 'Connexion refusée',
  sign_in_blocked: 'Connexion bloquée après trop de tentatives',
  password_link_sent: 'Lien de mot de passe envoyé',
  password_reset: 'Mot de passe changé avec un lien',
  recovery_email_changed: 'Adresse de récupération modifiée',
  second_step_abandoned: 'Mot de passe accepté, sans le code ensuite',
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
  mfa_added: 'Double authentification activée',
  mfa_removed: 'Double authentification retirée',
  mfa_refused: 'Code de vérification refusé',
  backup_codes_renewed: 'Nouveaux codes de secours créés',
  backup_code_used: 'Code de secours utilisé',
  right_lent: 'Droit prêté',
  right_returned: 'Droit rendu',
  setting_changed: 'Réglage modifié',
  school_changed: 'Nom ou logo de l’établissement modifié',
  teaching_given: 'Enseignement donné',
  teaching_changed: 'Enseignement modifié',
  teaching_ended: 'Enseignement terminé',
};

@Component({
  selector: 'gadia-activity',
  imports: [AeActions, AeBanner, AeButton, PageSection, AeSkeletonRows],
  template: `
    <gadia-page-section
      heading="Activité récente"
      detail="Ce qui s’est passé sur votre compte."
    >
      @if (events(); as list) {
        <ul class="flex flex-col">
          @for (event of list; track event.id) {
            <li
              class="flex flex-col gap-1 border-t border-border py-3 first:border-t-0 first:pt-0"
            >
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
          <button
            aeActions
            aeButton
            size="sm"
            [loading]="loading()"
            (click)="read(part)"
          >
            Réessayer
          </button>
        </ae-banner>
      } @else if (next()) {
        <div>
          <button aeButton [loading]="loading()" (click)="read(next())">
            Voir la suite
          </button>
        </div>
      }
    </gadia-page-section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Activity {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  readonly version = input(0);

  /** Null until the first answer */
  protected readonly events = signal<Event[] | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly problem = signal('');
  protected readonly names = EVENT_NAMES;
  protected readonly describeDevice = describeDevice;
  protected readonly formatMoment = formatMoment;

  /** Part of the list being read, null for its beginning */
  protected part: string | null = null;
  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      this.version();
      this.load(null);
    });
    inject(DestroyRef).onDestroy(() => this.pending.unsubscribe());
  }

  /** Two quick taps only ask once */
  protected read(part: string | null) {
    if (!this.loading()) this.load(part);
  }

  /** A new reading of the beginning replaces the one in progress */
  private load(part: string | null) {
    this.pending.unsubscribe();
    this.part = part;
    this.loading.set(true);
    this.pending = this.api
      .call('my_account.list_events', { query: { before: part } })
      .subscribe({
        next: ({ events, next }) => {
          this.loading.set(false);
          this.problem.set('');
          const known = part ? untracked(() => this.events() ?? []) : [];
          this.events.set([...known, ...events]);
          this.next.set(next);
          if (part) this.focus(`li:nth-child(${known.length + 1})`);
        },
        error: (failure: ApiFailure) => {
          this.loading.set(false);
          this.problem.set(describeFailure(failure));
        },
      });
  }
}
