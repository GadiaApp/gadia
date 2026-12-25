import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeField,
  AeInput,
  AeRadioGroup,
  ChoiceOption,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { today } from '@shared/dates';
import { nameOf } from '@shared/person-name';
import { ROLE_NAMES } from '@shared/roles';

import { StaffRole } from './staff-role';

const WHEN: ChoiceOption<'now' | 'later'>[] = [
  {
    value: 'now',
    label: 'Tout de suite',
    hint: 'La personne est déconnectée partout.',
  },
  { value: 'later', label: 'Après un jour choisi' },
];

/**
 * Ends a role at once, or after a last day. A role that has not begun is only cancelled.
 */
@Component({
  selector: 'gadia-role-end',
  imports: [AeBanner, AeButton, AeField, AeInput, AeRadioGroup],
  template: `
    <form
      class="flex flex-col gap-5"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      <p>
        <strong>{{ nameOf(held().person) }}</strong>, {{ names[held().role] }}
      </p>
      @if (hasBegun()) {
        <ae-field label="Fin du rôle">
          <ae-radio-group
            label="Fin du rôle"
            [options]="options"
            [value]="when()"
            (valueChange)="when.set($event)"
          />
        </ae-field>
        @if (when() === 'later') {
          <ae-field label="Dernier jour">
            <input
              #last
              aeInput
              type="date"
              [min]="firstDay"
              [max]="held().endsOn ?? ''"
              [value]="on()"
              (input)="on.set(last.value)"
            />
          </ae-field>
        }
        <p>
          Une fois le rôle terminé, les codes d’activation créés par cette
          personne et pas encore utilisés ne marcheront plus, sauf si un autre
          de ses rôles donne le même droit.
        </p>
      } @else {
        <p>Ce rôle n’a pas commencé. Il sera annulé.</p>
      }
      <div class="flex flex-wrap justify-end gap-3">
        <button aeButton type="button" (click)="closed.emit()">Revenir</button>
        <button aeButton variant="danger" type="submit" [loading]="sending()">
          {{ hasBegun() ? 'Terminer le rôle' : 'Annuler le rôle' }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleEnd {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);

  readonly held = input.required<StaffRole>();
  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly options = WHEN;
  protected readonly names = ROLE_NAMES;
  protected readonly nameOf = nameOf;
  protected readonly firstDay = today();
  protected readonly hasBegun = computed(
    () => this.held().startsOn <= this.firstDay,
  );
  protected readonly when = signal<'now' | 'later' | null>('now');
  protected readonly on = signal('');
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  protected submit() {
    if (this.sending()) return;
    const isLater = this.when() === 'later';
    if (isLater && !this.on())
      return this.problem.set('Choisissez le dernier jour.');
    const { id } = this.held();
    const body = { on: isLater ? this.on() : null };
    const change = this.api.call('staff.end', { params: { id }, body });
    this.problem.set('');
    this.sending.set(true);
    this.proof.before(change).subscribe({
      next: () => this.saved.emit(),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }
}
