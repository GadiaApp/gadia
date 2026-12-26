import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { AeButton, AeIcon, AeInput } from '@gadia/aether-ui';

import { dayWithin, formatShortDay, Period } from '@shared/dates';
import { counted } from '@shared/texts';

import { ImportAnswers } from './import-answers';
import { ShownImport } from './import-texts';
import { ItemPages } from './item-pages';
import { ReviewList } from './review-list';
import { countOf, Item } from './review-texts';

/** Shown first: a file about one class forgets all the others */
const FEW = 5;
const MANY = 10;

/**
 * The pupils that the files forget. They stay, unless the school gives their last day.
 */
@Component({
  selector: 'gadia-review-absents',
  imports: [AeButton, AeIcon, AeInput, ReviewList],
  template: `
    <div class="flex flex-col gap-0.5">
      <h2 class="ae-heading">{{ heading() }}</h2>
      <p class="ae-ui ae-muted">
        Les dossiers sont gardés. Un élève qui sort perd aussi sa place dans
        l’année suivante, s’il en a déjà une.
      </p>
    </div>
    <gadia-review-list [list]="absents" [lines]="lines" [folded]="isFolded()" />
    @if (isFolded()) {
      <div>
        <button aeButton size="sm" (click)="isOpen.set(true)">
          Voir les {{ total() }} élèves
        </button>
      </div>
    }
    <ng-template #lines let-items>
      <ul class="ae-card ae-card--flush gadia-rows">
        @for (
          item of isFolded() ? items.slice(0, few) : items;
          track item.key
        ) {
          @let until = lastDayOf(item);
          <li>
            <div class="gadia-rows__text">
              <span class="ae-ui ae-strong">{{ describe(item) }}</span>
              @if (item.values.leftOn; as day) {
                <span class="ae-small ae-muted"
                  >Sorti le {{ formatShortDay(day) }} selon le fichier</span
                >
              }
            </div>
            <fieldset class="flex flex-wrap items-center gap-x-5 gap-y-1">
              <legend class="ae-sr">Que faire pour {{ item.label }}</legend>
              <label class="ae-check" [class.is-checked]="!until">
                <input
                  type="radio"
                  class="ae-sr"
                  [name]="item.key"
                  [checked]="!until"
                  (change)="answers.answer(item, 'keep')"
                />
                <span class="ae-check__box ae-check__box--round"
                  ><ae-icon name="check" size="sm"
                /></span>
                <span class="ae-ui">Garder</span>
              </label>
              <label class="ae-check" [class.is-checked]="until">
                <input
                  type="radio"
                  class="ae-sr"
                  [name]="item.key"
                  [checked]="until"
                  (change)="answers.answer(item, suggestDay(item))"
                />
                <span class="ae-check__box ae-check__box--round"
                  ><ae-icon name="check" size="sm"
                /></span>
                <span class="ae-ui">Fin de scolarité</span>
              </label>
              @if (until) {
                <input
                  #day
                  aeInput
                  type="date"
                  class="w-[10.5rem]"
                  [attr.aria-label]="'Dernier jour de ' + item.label"
                  [min]="item.values.since ?? ''"
                  [max]="year().endsOn"
                  [value]="until"
                  (change)="
                    day.validity.valid &&
                    day.value &&
                    answers.answer(item, day.value)
                  "
                />
              }
            </fieldset>
          </li>
        }
      </ul>
    </ng-template>
  `,
  host: { class: 'flex flex-col gap-2.5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewAbsents {
  protected readonly answers = inject(ImportAnswers);

  readonly shown = input.required<ShownImport>();
  readonly year = input.required<Period>();

  protected readonly formatShortDay = formatShortDay;
  protected readonly few = FEW;
  protected readonly isOpen = signal(false);
  protected readonly total = computed(() =>
    countOf(this.shown().counts, 'absent'),
  );
  protected readonly isFolded = computed(
    () => !this.isOpen() && this.total() > MANY,
  );
  protected readonly heading = computed(() =>
    counted(
      this.total(),
      'élève absent du fichier',
      'élèves absents du fichier',
    ),
  );
  protected readonly absents = new ItemPages(() => ({
    importId: this.shown().id,
    version: this.shown().fingerprint,
    action: 'absent',
  }));

  protected describe({ label, values }: Item) {
    return values.className ? `${label}, ${values.className}` : label;
  }

  protected lastDayOf(item: Item) {
    const choice = this.answers.choiceOf(item, item.values.until);
    return choice === 'keep' ? null : choice;
  }

  /** The day of the file, or today, within their time in the class */
  protected suggestDay({ values }: Item) {
    const { endsOn } = this.year();
    const startsOn = values.since ?? this.year().startsOn;
    const { leftOn } = values;
    const isPossible = leftOn && leftOn >= startsOn && leftOn <= endsOn;
    return isPossible ? leftOn : dayWithin({ startsOn, endsOn });
  }
}
