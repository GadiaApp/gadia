import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AeActions,
  AeBadge,
  AeBanner,
  AeButton,
  AeCard,
  AeFooter,
  AeModal,
  AeSkeletonRows,
  AeToaster,
} from '@gadia/aether-ui';
import { finalize, Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { BackupCodes } from '@shared/backup-codes';

const FEW_CODES = 3;

/**
 * State of the second step. Nothing is shown to those who cannot have one.
 */
@Component({
  selector: 'gadia-second-step-card',
  imports: [
    AeActions,
    AeBadge,
    AeBanner,
    AeButton,
    AeCard,
    AeFooter,
    AeModal,
    AeSkeletonRows,
    BackupCodes,
    RouterLink,
  ],
  templateUrl: './second-step-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecondStepCard {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly toaster = inject(AeToaster);

  readonly version = input(0);
  readonly changed = output<void>();

  /** Null until the first answer */
  protected readonly state = signal<Response<'mfa.show'> | null>(null);
  protected readonly problem = signal('');
  protected readonly sending = signal(false);
  protected readonly removing = signal(false);
  protected readonly renewing = signal(false);
  protected readonly newCodes = signal<string[]>([]);
  protected readonly fewCodes = FEW_CODES;

  constructor() {
    effect(() => {
      this.version();
      this.load();
    });
  }

  protected load() {
    this.api.call('mfa.show').subscribe({
      next: (state) => {
        this.problem.set('');
        this.state.set(state);
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected renew() {
    this.renewing.set(false);
    this.send(this.api.call('mfa.renew_backup_codes'), ({ backupCodes }) =>
      this.newCodes.set(backupCodes),
    );
  }

  protected remove() {
    this.removing.set(false);
    this.send(this.api.call('mfa.remove'), () =>
      this.toaster.show('Double authentification retirée'),
    );
  }

  private send<Result>(
    call: Observable<Result>,
    next: (result: Result) => void,
  ) {
    if (this.sending()) return;
    this.sending.set(true);
    this.proof
      .before(call)
      .pipe(finalize(() => this.sending.set(false)))
      .subscribe({
        next: (result) => {
          next(result);
          this.changed.emit();
        },
        error: (failure: ApiFailure) =>
          this.toaster.show(describeFailure(failure), { tone: 'danger' }),
      });
  }
}
