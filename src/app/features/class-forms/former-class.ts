import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  model,
  Signal,
} from '@angular/core';
import { AeField, AeInput } from '@gadia/aether-ui';

const french = new Intl.Collator('fr', { numeric: true });

/**
 * Shows the pupils to place in a year to come one present class at a time: the whole school is
 * waiting at first. The pupils without a former class are always shown.
 */
export function byFormerClass<Pupil extends { formerClass: string | null }>(
  pupils: Signal<Pupil[]>,
) {
  const names = computed(() =>
    [...new Set(pupils().flatMap(({ formerClass }) => formerClass ?? []))].sort(
      french.compare,
    ),
  );

  /** Stays on the same class, or on all of them, until its pupils are placed */
  const chosen = linkedSignal<string[], string>({
    source: names,
    computation: (all, previous) => {
      const wasAsked = previous !== undefined && previous.source.length > 0;
      const isKept = wasAsked && ['', ...all].includes(previous.value);
      return isKept ? previous.value : (all[0] ?? '');
    },
  });
  const shown = computed(() =>
    pupils().filter(
      ({ formerClass }) =>
        !chosen() || !formerClass || formerClass === chosen(),
    ),
  );
  return { names, chosen, shown };
}

@Component({
  selector: 'gadia-former-class',
  imports: [AeField, AeInput],
  template: `
    <ae-field
      label="Classe actuelle"
      help="Gadia ne sait pas qui quitte l’établissement : ne placez pas ces élèves."
    >
      <select #field aeInput (change)="chosen.set(field.value)">
        <option value="" [selected]="!chosen()">Toutes les classes</option>
        @for (name of names(); track name) {
          <option [value]="name" [selected]="name === chosen()">
            {{ name }}
          </option>
        }
      </select>
    </ae-field>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormerClass {
  readonly names = input.required<string[]>();
  readonly chosen = model.required<string>();
}
