import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import { AeIcon } from '@gadia/aether-ui';

import { listed } from '@shared/texts';

import { colourName, COLOURS, Subject } from './subject-list';

/**
 * Chooses the colour of a subject, and tells which others already have it.
 */
@Component({
  selector: 'gadia-colour-choice',
  imports: [AeIcon],
  template: `
    <fieldset>
      <legend class="ae-label pb-1.5">
        Couleur : {{ colourName(colour()) }}
      </legend>
      <div class="flex flex-wrap gap-1.5">
        @for (one of colours; track one.number) {
          <label
            [class]="'gadia-swatch subject-' + one.number"
            [title]="one.name"
          >
            <input
              type="radio"
              name="subject-colour"
              class="sr-only"
              [value]="one.number"
              [checked]="one.number === colour()"
              [attr.aria-label]="one.name"
              (change)="colour.set(one.number)"
            />
            @if (one.number === colour()) {
              <ae-icon name="check" size="sm" />
            }
          </label>
        }
      </div>
      <p class="ae-small ae-muted pt-1.5">{{ sharing() }}</p>
    </fieldset>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColourChoice {
  readonly colour = model.required<number>();

  /** The other subjects of the school */
  readonly others = input.required<Subject[]>();

  protected readonly colours = COLOURS;
  protected readonly colourName = colourName;
  protected readonly sharing = computed(() => {
    const names = this.others()
      .filter(({ colour }) => colour === this.colour())
      .map(({ name }) => name);
    return names.length
      ? `Aussi utilisée par ${listed(names)}.`
      : 'Aucune autre matière ne l’utilise.';
  });
}
