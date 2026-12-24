import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeField,
  AeInput,
  AeRadioGroup,
  AeToaster,
} from '@gadia/aether-ui';
import { Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { formatDay, today } from '@shared/dates';
import { nameOf } from '@shared/person-name';
import { PersonPicker } from '@shared/person-picker';

import { ACCESS_OPTIONS, GuardianAccess } from './guardian-access';

type Pupil = Response<'pupils.show'>;
type Guardian = NonNullable<Pupil['guardians']>[number];

/**
 * Adds a guardian to a pupil, or changes what one can do from a day on.
 */
@Component({
  selector: 'gadia-guardian-form',
  imports: [AeBanner, AeButton, AeField, AeInput, AeRadioGroup, PersonPicker],
  templateUrl: './guardian-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuardianForm {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly toaster = inject(AeToaster);
  private readonly picker = viewChild(PersonPicker);

  readonly pupil = input.required<Pupil>();

  /** Null to add somebody */
  readonly guardian = input.required<Guardian | null>();
  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly options = ACCESS_OPTIONS;
  protected readonly firstDay = today();
  protected readonly access = signal<GuardianAccess | null>(null);
  protected readonly from = signal(this.firstDay);
  protected readonly confirming = signal(false);
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  protected readonly excluded = computed(() => [
    this.pupil().id,
    ...(this.pupil().guardians ?? []).map(({ id }) => id),
  ]);
  protected readonly removal = computed(() => {
    const guardian = this.guardian();
    if (!guardian) return '';
    const day = formatDay(this.from());
    return `${nameOf(guardian)} ne verra plus rien de ${nameOf(this.pupil())} à partir du ${day}.`;
  });

  protected submit() {
    if (this.sending()) return;
    const change = this.read();
    if (typeof change === 'string') {
      this.problem.set(change);
      return;
    }
    this.problem.set('');
    const isRemoval = this.guardian() !== null && this.access() === 'none';
    if (isRemoval && !this.confirming()) {
      this.confirming.set(true);
      return;
    }
    this.send(change);
  }

  /** Returns the change to send, or what is missing */
  private read(): Observable<unknown> | string {
    const [guardian, access, from] = [
      this.guardian(),
      this.access(),
      this.from(),
    ];
    const picked = this.picker()?.picked() ?? null;
    if (!guardian && !picked)
      return 'Choisissez une personne, ou créez-en une nouvelle.';
    if (!access) return 'Choisissez un accès.';
    if (!from) return 'Choisissez une date.';
    const { id } = this.pupil();
    if (guardian) {
      const params = { id, guardianId: guardian.id };
      const body = { access, from };
      return this.api.call('guardians.change_access', { params, body });
    }
    const body = { ...picked!.who, access, from };
    return this.api.call('guardians.add', { params: { id }, body });
  }

  private send(change: Observable<unknown>) {
    this.sending.set(true);
    this.proof.before(change).subscribe({
      next: () => {
        this.toaster.show(
          this.guardian() ? 'Accès enregistré.' : 'Responsable ajouté.',
          { tone: 'success' },
        );
        this.saved.emit();
      },
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.confirming.set(false);
        this.problem.set(describeFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }
}
