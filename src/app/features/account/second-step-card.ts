import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
  AeFooter,
  AeModal,
  AeSkeletonRows,
  AeToaster,
} from '@gadia/aether-ui';
import { finalize, Observable, tap } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { KeptCodes } from '@core/kept-codes';
import { Proof } from '@core/proof';
import { Session } from '@core/session';
import { BackupCodes } from '@shared/backup-codes';
import { injectFocus } from '@shared/focus';
import { PageSection } from '@shared/page-section';

const FEW_CODES = 3;
const ALREADY_REMOVED = 'La double authentification était déjà retirée.';
const MAYBE_RENEWED =
  'Gadia n’a pas répondu. Vos anciens codes ne marchent peut-être plus : créez-en de nouveaux.';
const MAYBE_REMOVED =
  'Gadia n’a pas répondu. La double authentification est peut-être déjà retirée.';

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
    PageSection,
    AeFooter,
    AeModal,
    AeSkeletonRows,
    BackupCodes,
    RouterLink,
  ],
  templateUrl: './second-step-card.html',
  host: { '[class.hidden]': '!isShown()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecondStepCard {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  private readonly keptCodes = inject(KeptCodes);
  private readonly proof = inject(Proof);
  private readonly session = inject(Session);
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

  /** Before the answer, the roles tell whether there will be something to show */
  protected readonly isShown = computed(() => {
    const state = this.state();
    if (state) return state.isOffered || state.isEnabled;
    return this.session.account()?.roles.some((role) => role !== 'pupil');
  });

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
    this.keptCodes.areAwaited.set(true);
    const call = this.api
      .call('mfa.renew_backup_codes')
      .pipe(tap(({ backupCodes }) => this.newCodes.set(backupCodes)));
    this.send(call, MAYBE_RENEWED, () =>
      this.keptCodes.areAwaited.set(this.newCodes().length > 0),
    );
  }

  protected keep() {
    this.newCodes.set([]);
    this.keptCodes.areAwaited.set(false);
  }

  protected remove() {
    this.removing.set(false);
    const call = this.api.call('mfa.remove').pipe(
      tap(() => {
        this.toaster.show('Double authentification retirée');
        this.focus('h2');
      }),
    );
    this.send(call, MAYBE_REMOVED);
  }

  /** After a failure, the state is read again: the change may have been made */
  private send(
    call: Observable<unknown>,
    whenLost: string,
    end = () => undefined as void,
  ) {
    if (this.sending()) return;
    this.sending.set(true);
    const finish = () => {
      this.sending.set(false);
      end();
    };
    this.proof
      .before(call)
      .pipe(finalize(finish))
      .subscribe({
        next: () => this.changed.emit(),
        error: (failure: ApiFailure) => {
          this.toaster.show(this.describe(failure, whenLost), {
            tone: 'danger',
          });
          this.load();
        },
      });
  }

  private describe(failure: ApiFailure, whenLost: string) {
    if (failure.kind === 'unreachable') return whenLost;
    if (failure.code === 'E_MFA_MISSING') return ALREADY_REMOVED;
    return describeFailure(failure);
  }
}
