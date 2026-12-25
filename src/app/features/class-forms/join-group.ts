import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { AeBanner, AeButton, AeField, AeInput } from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { Proof } from '@core/proof';
import { SchoolYear } from '@core/school-years';
import { dayWithin } from '@shared/dates';
import { nameOf } from '@shared/person-name';
import { listed } from '@shared/texts';

import {
  describeMove,
  describePupils,
  describeRefusal,
  Done,
  NamedPupil,
} from './enrolment-texts';
import { GroupChoice, GroupSelect } from './group-select';

interface Joining extends NamedPupil {
  /** Where the pupil already is, when the page knows it */
  others?: { id: string }[];
}

/**
 * Adds pupils to a group, or puts those who have no class in one.
 */
@Component({
  selector: 'gadia-join-group',
  imports: [AeBanner, AeButton, AeField, AeInput, GroupSelect],
  template: `
    <form
      class="flex flex-col gap-4"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      <div>
        <p class="ae-strong">{{ describePupils(pupils()) }}</p>
        @if (pupils().length > 1) {
          <p class="ae-small ae-muted">{{ names() }}</p>
        }
      </div>
      <gadia-group-select
        [label]="kind() === 'class' ? 'Classe' : 'Groupe'"
        [kind]="kind()"
        [yearId]="year().id"
        [levelId]="levelId()"
        [(chosen)]="target"
      />
      @if (present().length) {
        <p class="ae-ui" role="status">
          {{ describePupils(present()) }}
          {{ present().length > 1 ? 'y sont déjà.' : 'y est déjà.' }}
        </p>
      }
      <ae-field label="Premier jour">
        <input
          #date
          aeInput
          type="date"
          [min]="year().startsOn"
          [max]="year().endsOn"
          [value]="day()"
          (input)="day.set(date.value)"
        />
      </ae-field>
      <div class="flex flex-wrap justify-end gap-3">
        <button aeButton type="button" (click)="closed.emit()">Annuler</button>
        <button
          aeButton
          variant="primary"
          type="submit"
          [disabled]="!joining().length"
          [loading]="sending()"
        >
          {{ kind() === 'class' ? 'Inscrire' : 'Ajouter' }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JoinGroup {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);

  readonly kind = input.required<'class' | 'group'>();
  readonly year = input.required<SchoolYear>();
  readonly pupils = input.required<Joining[]>();
  readonly levelId = input<string>();
  readonly saved = output<Done>();
  readonly closed = output<void>();

  protected readonly describePupils = describePupils;
  protected readonly target = signal<GroupChoice | null>(null);
  protected readonly day = linkedSignal(() => dayWithin(this.year()));
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly names = computed(() => listed(this.pupils().map(nameOf)));
  protected readonly present = computed(() =>
    this.pupils().filter(({ others }) =>
      others?.some(({ id }) => id === this.target()?.id),
    ),
  );
  protected readonly joining = computed(() =>
    this.pupils().filter((pupil) => !this.present().includes(pupil)),
  );

  protected submit() {
    if (this.sending()) return;
    const [target, from, pupils] = [this.target(), this.day(), this.joining()];
    if (!target)
      return this.problem.set(
        this.kind() === 'class'
          ? 'Choisissez une classe.'
          : 'Choisissez un groupe.',
      );
    if (!from) return this.problem.set('Choisissez le premier jour.');
    const request = {
      params: { id: target.id },
      body: { pupilIds: pupils.map(({ id }) => id), from },
    };
    this.problem.set('');
    this.sending.set(true);
    this.proof.before(this.api.call('enrolments.enrol', request)).subscribe({
      next: () =>
        this.saved.emit({ text: describeMove(pupils, target.name, from) }),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeRefusal(failure, pupils));
      },
      complete: () => this.sending.set(false),
    });
  }
}
