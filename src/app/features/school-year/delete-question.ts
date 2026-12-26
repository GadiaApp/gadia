import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { AeButton } from '@gadia/aether-ui';

/**
 * Asks before a deletion, in the place of what would go.
 */
@Component({
  selector: 'gadia-delete-question',
  imports: [AeButton],
  template: `
    <p class="ae-ui ae-strong">Supprimer « {{ name() }} » ?</p>
    <p class="ae-ui">{{ detail() }}</p>
    <div class="flex gap-2">
      <button aeButton size="sm" (click)="kept.emit()">Garder</button>
      <button
        aeButton
        variant="danger"
        size="sm"
        [loading]="sending()"
        (click)="confirmed.emit()"
      >
        Supprimer
      </button>
    </div>
  `,
  host: {
    class: 'gadia-delete-question',
    role: 'group',
    '[attr.aria-label]': '"Supprimer « " + name() + " » ?"',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteQuestion {
  readonly name = input.required<string>();
  readonly detail = input.required<string>();
  readonly sending = input(false);
  readonly kept = output<void>();
  readonly confirmed = output<void>();
}
