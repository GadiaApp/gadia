import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeField,
  AeFooter,
  AeInput,
  AeModal,
  AeSkeletonRows,
  AeToaster,
} from '@gadia/aether-ui';
import { finalize, Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { School } from '@core/school';
import { CodeInput } from '@shared/code-input';
import { formatMoment } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { PageSection } from '@shared/page-section';

const WRONG_ADDRESS = 'Cette adresse e-mail est incorrecte.';

/**
 * Address that can receive a link when the password is forgotten. A code sent to it proves
 * that the person reads it. Nothing is shown when the school cannot send mail.
 */
@Component({
  selector: 'gadia-recovery-email',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeField,
    AeFooter,
    AeInput,
    AeModal,
    AeSkeletonRows,
    CodeInput,
    PageSection,
    ReactiveFormsModule,
  ],
  templateUrl: './recovery-email.html',
  host: { '[class.hidden]': '!school.identity()?.canSendMail' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecoveryEmailCard {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  private readonly proof = inject(Proof);
  private readonly toaster = inject(AeToaster);
  protected readonly school = inject(School);

  readonly version = input(0);
  readonly changed = output<void>();

  /** Null until the first answer */
  protected readonly state = signal<Response<'recovery_email.show'> | null>(
    null,
  );
  protected readonly address = new FormControl('', { nonNullable: true });
  protected readonly code = signal('');
  protected readonly isEditing = signal(false);
  protected readonly sending = signal(false);
  protected readonly removing = signal(false);
  protected readonly error = signal('');
  protected readonly problem = signal('');
  protected readonly formatMoment = formatMoment;

  protected readonly view = computed(() => {
    const now = this.state();
    if (this.isEditing()) return 'address';
    if (now?.pending) return 'code';
    return now?.address ? 'kept' : 'address';
  });

  /** Null once the address can be used */
  protected readonly waitsUntil = computed(() => {
    const date = this.state()?.usableFrom;
    return date && new Date(date) > new Date() ? date : null;
  });

  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly codeField = viewChild(CodeInput);

  constructor() {
    effect(() => {
      this.version();
      if (this.school.identity()?.canSendMail) untracked(() => this.load());
    });
  }

  protected load(focused = '') {
    this.api.call('recovery_email.show').subscribe({
      next: (state) => {
        this.problem.set('');
        this.state.set(state);
        if (focused) this.focus(focused);
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected edit(address: string) {
    this.address.setValue(address);
    this.clearErrors();
    this.isEditing.set(true);
    this.focus('input');
  }

  protected leaveEdit() {
    this.clearErrors();
    this.isEditing.set(false);
    this.focus('h2');
  }

  protected save() {
    const address = this.address.value.trim();
    this.error.set(address ? '' : 'Indiquez votre adresse e-mail.');
    if (this.error()) this.field()?.nativeElement.focus();
    else this.ask(address);
  }

  protected ask(address: string, isAgain = false) {
    const call = this.api.call('recovery_email.ask', { body: { address } });
    this.send(this.proof.before(call), () => {
      this.isEditing.set(false);
      this.code.set('');
      if (isAgain) this.toaster.show('Un autre code est parti');
      this.load('gadia-code-input input');
    });
  }

  protected confirm() {
    if (this.sending()) return;
    if (!this.code()) {
      this.error.set('Indiquez le code.');
      this.codeField()?.focus();
      return;
    }
    const body = { code: this.code() };
    this.send(this.api.call('recovery_email.confirm', { body }), () => {
      this.code.set('');
      this.finish('Adresse vérifiée');
    });
  }

  protected remove() {
    this.removing.set(false);
    const call = this.api.call('recovery_email.remove');
    this.send(this.proof.before(call), () => this.finish('Adresse retirée'));
  }

  private finish(text: string) {
    this.toaster.show(text);
    this.focus('h2');
    this.changed.emit();
  }

  private send(call: Observable<unknown>, done: () => void) {
    if (this.sending()) return;
    this.clearErrors();
    this.sending.set(true);
    call.pipe(finalize(() => this.sending.set(false))).subscribe({
      next: done,
      error: (failure: ApiFailure) => this.fail(failure),
    });
  }

  private fail(failure: ApiFailure) {
    if (failure.code === 'E_WRONG_EMAIL_CODE') {
      this.error.set(describeFailure(failure));
      this.codeField()?.clear();
      this.codeField()?.focus();
    } else if (failure.code === 'VALIDATION_ERROR') {
      this.error.set(WRONG_ADDRESS);
      this.field()?.nativeElement.focus();
    } else this.problem.set(describeFailure(failure));
  }

  private clearErrors() {
    this.error.set('');
    this.problem.set('');
  }
}
