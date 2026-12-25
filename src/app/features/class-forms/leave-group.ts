import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { AeBanner, AeButton, AeField, AeInput } from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { Proof } from '@core/proof';
import { SchoolYear } from '@core/school-years';
import { dayWithin, formatShortDay } from '@shared/dates';

import {
  describePupils,
  describeRefusal,
  Done,
  NamedPupil,
} from './enrolment-texts';

/**
 * Takes pupils out of a group, at once or after a last day.
 */
@Component({
  selector: 'gadia-leave-group',
  imports: [AeBanner, AeButton, AeField, AeInput],
  template: `
    <form
      class="flex flex-col gap-4"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      <p>
        <strong>{{ describePupils(pupils()) }}</strong>
        {{ pupils().length > 1 ? 'quitteront' : 'quittera' }} le groupe
        {{ group().name }}. Ses professeurs ne verront plus
        {{ pupils().length > 1 ? 'leurs dossiers' : 'son dossier' }}, sauf s’ils
        enseignent aussi dans une autre de ses classes.
      </p>
      <ae-field
        label="Dernier jour"
        help="Sans date, le changement est immédiat."
      >
        <input
          #date
          aeInput
          type="date"
          [min]="firstDay()"
          [max]="year().endsOn"
          [value]="on()"
          (input)="on.set(date.value)"
        />
      </ae-field>
      <div class="flex flex-wrap justify-end gap-3">
        <button aeButton type="button" (click)="closed.emit()">Annuler</button>
        <button aeButton variant="danger" type="submit" [loading]="sending()">
          Retirer
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveGroup {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);

  readonly group = input.required<{ id: string; name: string }>();
  readonly year = input.required<SchoolYear>();
  readonly pupils = input.required<NamedPupil[]>();
  readonly saved = output<Done>();
  readonly closed = output<void>();

  protected readonly describePupils = describePupils;
  protected readonly firstDay = () => dayWithin(this.year());
  protected readonly on = signal('');
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  protected submit() {
    if (this.sending()) return;
    const [pupils, on] = [this.pupils(), this.on() || null];
    const request = {
      params: { id: this.group().id },
      body: { pupilIds: pupils.map(({ id }) => id), on },
    };
    this.problem.set('');
    this.sending.set(true);
    this.proof.before(this.api.call('enrolments.remove', request)).subscribe({
      next: () => this.saved.emit({ text: this.describe(pupils, on) }),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeRefusal(failure, pupils));
      },
      complete: () => this.sending.set(false),
    });
  }

  private describe(pupils: NamedPupil[], on: string | null) {
    const [who, isOne] = [describePupils(pupils), pupils.length === 1];
    return on
      ? `${who} ${isOne ? 'quittera' : 'quitteront'} le groupe après le ${formatShortDay(on)}`
      : `${who} ${isOne ? 'n’est plus' : 'ne sont plus'} dans le groupe`;
  }
}
