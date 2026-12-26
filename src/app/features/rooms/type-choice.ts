import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
} from '@angular/core';
import { AeCheckbox } from '@gadia/aether-ui';

import { RoomType } from './room-list';

/**
 * The types of a room: a laboratory can also be an ordinary classroom.
 */
@Component({
  selector: 'gadia-type-choice',
  imports: [AeCheckbox],
  template: `
    <fieldset>
      <legend class="ae-label">Types, un ou plusieurs</legend>
      <div class="flex flex-wrap gap-x-5">
        @for (type of types(); track type.id) {
          <ae-checkbox
            class="gadia-tall-check"
            [label]="type.name"
            [value]="chosen().includes(type.id)"
            (valueChange)="toggle(type.id, !!$event)"
          />
        } @empty {
          <p class="ae-ui ae-muted py-2">
            Aucun type. Vous pouvez en créer depuis « Types de salle ».
          </p>
        }
      </div>
    </fieldset>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TypeChoice {
  readonly types = input.required<RoomType[]>();
  readonly chosen = model.required<string[]>();

  protected toggle(id: string, isChosen: boolean) {
    this.chosen.update((ids) => {
      const others = ids.filter((one) => one !== id);
      return isChosen ? [...others, id] : others;
    });
  }
}
