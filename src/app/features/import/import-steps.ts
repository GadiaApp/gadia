import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { AeIcon } from '@gadia/aether-ui';

import { Source } from './import-texts';

export type Step = 1 | 2 | 3 | 4 | 5;

const NAMES = [
  'Choisir la source',
  'Déposer les fichiers',
  'Associer les colonnes',
  'Vérifier',
  'Résultat',
];
const COLUMNS_STEP = 3;

/**
 * Where the person is in the import. Only the CSV files have columns to choose.
 */
@Component({
  selector: 'gadia-import-steps',
  imports: [AeIcon],
  template: `
    <nav aria-label="Étapes de l’import">
      <ol class="gadia-steps">
        @for (one of steps(); track one.number) {
          <li
            [class.is-current]="one.isCurrent"
            [class.is-done]="one.isDone"
            [attr.aria-current]="one.isCurrent ? 'step' : null"
          >
            <span class="gadia-steps__mark" aria-hidden="true">
              @if (one.isDone) {
                <ae-icon name="check" size="sm" />
              } @else {
                {{ one.number }}
              }
            </span>
            <span class="flex flex-col">
              <span class="ae-ui">{{ one.name }}</span>
              <span class="ae-small ae-muted">{{ one.state }}</span>
            </span>
          </li>
        }
      </ol>
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportSteps {
  readonly current = input.required<Step>();
  readonly source = input.required<Source>();

  protected readonly steps = computed(() =>
    NAMES.map((name, index) => {
      const number = index + 1;
      const isSkipped = number === COLUMNS_STEP && this.source() !== 'csv';
      const isCurrent = number === this.current();
      const isDone = number < this.current() && !isSkipped;
      return {
        name,
        number,
        isCurrent,
        isDone,
        state: this.describe(isSkipped, isCurrent, isDone),
      };
    }),
  );

  private describe(isSkipped: boolean, isCurrent: boolean, isDone: boolean) {
    if (isSkipped) return 'Pour les fichiers CSV';
    if (isCurrent) return 'Étape en cours';
    return isDone ? 'Terminé' : 'À venir';
  }
}
