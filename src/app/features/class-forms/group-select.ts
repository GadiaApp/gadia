import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { AeBanner, AeField, AeInput } from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { counted } from '@shared/texts';

export type GroupChoice = Response<'groups.overview'>['groups'][number];

/**
 * Chooses a class or a group of a year. Those of the same level come first.
 */
@Component({
  selector: 'gadia-group-select',
  imports: [AeBanner, AeField, AeInput],
  template: `
    @if (problem()) {
      <ae-banner tone="danger">{{ problem() }}</ae-banner>
    }
    <ae-field [label]="label()">
      <select #field aeInput (change)="pick(field.value)">
        <option value="">
          {{ kind() === 'class' ? 'Choisir une classe' : 'Choisir un groupe' }}
        </option>
        @for (one of choices(); track one.id) {
          <option [value]="one.id" [selected]="one.id === chosen()?.id">
            {{ one.name }}, {{ counted(one.pupils, 'élève') }}
          </option>
        }
      </select>
    </ae-field>
  `,
  host: { class: 'flex flex-col gap-3' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroupSelect {
  private readonly api = inject(ApiClient);

  readonly label = input.required<string>();
  readonly yearId = input.required<string>();
  readonly kind = input.required<'class' | 'group'>();
  readonly levelId = input<string>();

  /** The class that the pupils leave, for instance */
  readonly withoutId = input<string>();
  readonly chosen = model<GroupChoice | null>(null);

  protected readonly counted = counted;
  protected readonly problem = signal('');
  private readonly groups = signal<GroupChoice[]>([]);

  readonly choices = computed(() => {
    const isNear = (group: GroupChoice) => group.level?.id === this.levelId();
    const groups = this.groups().filter(
      ({ id, kind }) => kind === this.kind() && id !== this.withoutId(),
    );
    return [
      ...groups.filter(isNear),
      ...groups.filter((group) => !isNear(group)),
    ];
  });

  constructor() {
    effect((onCleanup) => {
      const params = { id: this.yearId() };
      const asked = this.api.call('groups.overview', { params }).subscribe({
        next: ({ groups }) => this.groups.set(groups),
        error: (failure: ApiFailure) =>
          this.problem.set(describeFailure(failure)),
      });
      onCleanup(() => asked.unsubscribe());
    });
  }

  protected pick(id: string) {
    this.chosen.set(this.choices().find((one) => one.id === id) ?? null);
  }
}
