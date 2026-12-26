import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import { AeBanner, AeInput } from '@gadia/aether-ui';

import { LevelDuration } from '@shared/level-durations';
import { counted, formatHours } from '@shared/texts';

/** The new duration of each level that changes, by level */
export type NewDurations = ReadonlyMap<string, number | null>;

const MIXED = 'mixed';
const USUAL = [60, 90, 120, 150, 180, 210, 240, 270, 300];

/** The levels whose courses would really change */
export const changedLevels = (known: LevelDuration[], chosen: NewDurations) =>
  known.flatMap((one) => {
    const minutes = chosen.get(one.level.id);
    const isSame = minutes === one.minutes && !one.isMixed;
    return minutes === undefined || isSame ? [] : [{ ...one, next: minutes }];
  });

const describe = (minutes: number | null) =>
  formatHours(minutes) || 'durée non précisée';

/**
 * Chooses how long a subject lasts each week, for whole levels, and says how many courses
 * change before anything is saved.
 */
@Component({
  selector: 'gadia-duration-choice',
  imports: [AeBanner, AeInput],
  template: `
    <h3 class="ae-subheading">Durée par semaine</h3>
    @for (row of rows(); track row.id) {
      <div class="flex items-center gap-3">
        <label [for]="'duration-' + row.id" class="flex flex-1 flex-col">
          <span class="ae-ui ae-strong">{{ row.name }}</span>
          <span class="ae-small ae-muted">{{ row.places }}</span>
        </label>
        <select
          #field
          aeInput
          class="w-[190px]"
          [id]="'duration-' + row.id"
          (change)="choose(row.id, field.value)"
        >
          @if (row.isMixed) {
            <option [value]="mixed" [selected]="row.value === mixed">
              Selon la classe
            </option>
          }
          <option value="" [selected]="row.value === ''">Non précisée</option>
          @for (one of row.options; track one.value) {
            <option [value]="one.value" [selected]="one.value === row.value">
              {{ one.label }}
            </option>
          }
        </select>
      </div>
    }
    @if (warning(); as text) {
      <ae-banner tone="warning" [heading]="text.heading">{{
        text.detail
      }}</ae-banner>
    }
  `,
  host: { class: 'flex flex-col gap-2 pt-1' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DurationChoice {
  readonly known = input.required<LevelDuration[]>();
  readonly chosen = model.required<NewDurations>();
  protected readonly mixed = MIXED;

  protected readonly rows = computed(() =>
    this.known().map(({ level, count, minutes, isMixed }) => {
      const chosen = this.chosen().get(level.id);
      const shown = chosen === undefined ? minutes : chosen;
      const durations = new Set([...USUAL, ...(minutes ? [minutes] : [])]);
      return {
        id: level.id,
        name: level.name,
        places: counted(count, 'enseignement'),
        isMixed,
        value:
          isMixed && chosen === undefined ? MIXED : shown ? String(shown) : '',
        options: [...durations]
          .sort((a, b) => a - b)
          .map((one) => ({
            value: String(one),
            label: `${formatHours(one)} par semaine`,
          })),
      };
    }),
  );

  protected readonly warning = computed(() => {
    const changed = changedLevels(this.known(), this.chosen());
    const total = changed.reduce((sum, { count }) => sum + count, 0);
    if (!total) return null;
    const details = changed.map(
      ({ level, count, minutes, isMixed, next }) =>
        `${count} en ${level.name}, ${isMixed ? 'de durées différentes' : `de ${describe(minutes)}`} à ${describe(next)}.`,
    );
    return {
      heading: `${counted(total, 'enseignement')} ${total > 1 ? 'vont' : 'va'} changer.`,
      detail: `${details.join(' ')} Les autres niveaux ne changent pas.`,
    };
  });

  protected choose(levelId: string, value: string) {
    const chosen = new Map(this.chosen());
    if (value === MIXED) chosen.delete(levelId);
    else chosen.set(levelId, value ? Number(value) : null);
    this.chosen.set(chosen);
  }
}
