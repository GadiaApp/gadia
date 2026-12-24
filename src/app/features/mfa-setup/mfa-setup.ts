import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeLink,
  AeSkeletonRows,
} from '@gadia/aether-ui';
import { finalize, Observable, tap } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { KeptCodes } from '@core/kept-codes';
import { Proof } from '@core/proof';
import { readReturnAddress } from '@core/return-address';
import { Session } from '@core/session';
import { AuthLayout } from '@shared/auth-layout';
import { BackupCodes } from '@shared/backup-codes';
import { CodeInput } from '@shared/code-input';
import { injectFocus } from '@shared/focus';

import { QrCode } from './qr-code';

const HEADINGS = {
  loading: 'Double authentification',
  intro: 'Double authentification',
  scan: 'Ajouter Gadia à l’application',
  codes: 'Gardez vos codes de secours',
};
const MAYBE_DONE =
  'La double authentification est peut-être déjà activée. Rechargez la page. Si elle l’est, créez de nouveaux codes de secours dans « Mon compte ».';
const WRONG =
  'Ce code est incorrect. Vérifiez l’heure de votre téléphone. Si l’application contient plusieurs fois Gadia, gardez la dernière ajoutée.';

/**
 * Adds a second step in three times: why, the QR code with the first code, then the backup
 * codes. The secret and the codes only stay in memory.
 */
@Component({
  selector: 'gadia-mfa-setup',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeLink,
    AeSkeletonRows,
    AuthLayout,
    BackupCodes,
    CodeInput,
    FormsModule,
    QrCode,
    RouterLink,
  ],
  templateUrl: './mfa-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MfaSetup implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly keptCodes = inject(KeptCodes);
  private readonly proof = inject(Proof);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  private readonly focus = injectFocus();

  readonly returnAddress = input<string | undefined>(undefined, {
    alias: 'retour',
  });

  protected readonly part = signal<keyof typeof HEADINGS>('loading');
  protected readonly heading = computed(() => HEADINGS[this.part()]);
  protected readonly isRequired = computed(
    () => this.session.step() === 'setup',
  );
  protected readonly secret = signal({ secret: '', uri: '' });
  protected readonly spacedSecret = computed(() =>
    this.secret().secret.replace(/(.{4})(?=.)/g, '$1 '),
  );
  protected readonly code = signal('');
  protected readonly backupCodes = signal<string[]>([]);
  protected readonly isKept = signal(false);
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly codeError = signal('');
  private readonly field = viewChild(CodeInput);

  /** The answer of the last confirmation never came: it may have been made */
  private isAnswerLost = false;

  ngOnInit() {
    this.load();
  }

  protected load() {
    this.send(this.api.call('mfa.show'), ({ isEnabled, isOffered }) => {
      if (isEnabled || !isOffered) this.router.navigateByUrl('/compte');
      else this.part.set('intro');
    });
  }

  protected start() {
    const change = this.proof.before(this.api.call('mfa.start'));
    this.send(change, (secret) => {
      this.secret.set(secret);
      this.go('scan');
    });
  }

  protected confirm() {
    if (this.sending()) return;
    const code = this.code();
    this.codeError.set(code ? '' : 'Indiquez le code.');
    if (!code) {
      this.field()?.focus();
      return;
    }
    const call = this.api.call('mfa.confirm', { body: { code } });
    const change = this.proof.before(call).pipe(
      tap({ subscribe: () => this.keptCodes.areAwaited.set(true) }),
      finalize(() => this.keptCodes.areAwaited.set(this.part() === 'codes')),
    );
    this.send(change, ({ backupCodes }) => {
      this.secret.set({ secret: '', uri: '' });
      this.backupCodes.set(backupCodes);
      this.go('codes');
    });
  }

  /** The API opens the other pages as soon as the second step exists: the session is read again */
  protected finish() {
    this.send(this.session.refresh(), () => {
      this.keptCodes.areAwaited.set(false);
      this.router.navigateByUrl(
        this.isFromAccount
          ? '/compte'
          : readReturnAddress(this.returnAddress()),
      );
    });
  }

  protected signOut() {
    this.send(this.session.signOut(), () => undefined);
  }

  /** Someone who chose to add a second step comes from their account */
  private readonly isFromAccount = this.session.step() === 'done';

  private go(part: 'scan' | 'codes') {
    this.part.set(part);
    this.focus('h1');
  }

  private send<Result>(
    call: Observable<Result>,
    next: (result: Result) => void,
  ) {
    if (this.sending()) return;
    this.sending.set(true);
    this.problem.set('');
    call.pipe(finalize(() => this.sending.set(false))).subscribe({
      next,
      error: (failure: ApiFailure) => this.fail(failure),
    });
  }

  private fail(failure: ApiFailure) {
    const isWrong = failure.code === 'E_WRONG_SECOND_STEP';
    if (failure.code === 'E_MFA_EXISTS' || (isWrong && this.isAnswerLost))
      this.problem.set(MAYBE_DONE);
    else if (isWrong) this.codeError.set(WRONG);
    else this.problem.set(describeFailure(failure));
    if (this.part() !== 'scan') return;
    if (failure.kind === 'unreachable') this.isAnswerLost = true;
    else this.field()?.clear();
    this.field()?.focus();
    if (failure.kind === 'unreachable') this.field()?.selectAll();
  }
}
