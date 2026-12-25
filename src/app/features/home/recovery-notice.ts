import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AeBanner } from '@gadia/aether-ui';

import { ApiClient, Response } from '@core/api-client';
import { School } from '@core/school';
import { formatMoment } from '@shared/dates';

type Recovery = Response<'recovery_email.show'>;

/**
 * Address added a few days ago, and not usable yet: somebody else may have added it with a
 * stolen password. Without an answer, the home stays as it is: the account says the same thing.
 */
@Component({
  selector: 'gadia-recovery-notice',
  imports: [AeBanner],
  template: `
    @if (added(); as recovery) {
      <ae-banner tone="warning" heading="Nouvelle adresse de récupération">
        {{ recovery.address }} pourra servir à changer votre mot de passe à
        partir du {{ formatMoment(recovery.usableFrom!) }}. Si ce n’est pas
        vous, changez votre mot de passe dans « Mon compte » : l’adresse sera
        retirée.
      </ae-banner>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecoveryNotice {
  private readonly api = inject(ApiClient);
  private readonly school = inject(School);
  private readonly destroyed = inject(DestroyRef);
  protected readonly added = signal<Recovery | null>(null);
  protected readonly formatMoment = formatMoment;

  constructor() {
    effect(() => {
      if (this.school.identity()?.canSendMail) untracked(() => this.load());
    });
  }

  private load() {
    const answer = this.api.call('recovery_email.show');
    answer.pipe(takeUntilDestroyed(this.destroyed)).subscribe({
      next: (state) => {
        const { usableFrom } = state;
        const isWaiting = usableFrom && new Date(usableFrom) > new Date();
        this.added.set(isWaiting ? state : null);
      },
      error: () => {},
    });
  }
}
