import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { AeBadge, AeButton, AeInput } from '@gadia/aether-ui';

import { counted } from '@shared/texts';

import { ImportAnswers } from './import-answers';
import { ShownImport } from './import-texts';
import { ItemPages } from './item-pages';
import { ReviewList } from './review-list';
import { Item } from './review-texts';

type Level = 'full' | 'follow' | 'none';

const LEVELS: Record<Level, string> = {
  full: 'Accès complet',
  follow: 'Suivi',
  none: 'Aucun accès',
};

export const countWaiting = ({ waitingAccesses }: ShownImport) =>
  waitingAccesses.reduce((total, { count }) => total + count, 0);

/**
 * What each new guardian will see. The file only proposes: without a confirmation, they see
 * nothing.
 */
@Component({
  selector: 'gadia-review-accesses',
  imports: [AeBadge, AeButton, AeInput, ReviewList],
  template: `
    <div class="flex flex-col gap-0.5">
      <h2 class="ae-heading">Niveau d’accès des responsables</h2>
      <p class="ae-ui ae-muted">
        Sans votre confirmation, ils ne verront rien.
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      @for (one of proposals(); track one.level) {
        <button
          aeButton
          size="sm"
          [disabled]="answers.isBusy()"
          (click)="answers.accept(one.level)"
        >
          Confirmer « {{ one.name }} » pour
          {{ counted(one.count, 'responsable') }}
        </button>
      }
      @if (!waiting()) {
        <ae-badge tone="success" icon="check-circle"
          >Tous les niveaux sont confirmés</ae-badge
        >
      }
    </div>
    <gadia-review-list [list]="links" [lines]="lines" />
    <ng-template #lines let-items>
      <div class="ae-tablewrap">
        <table class="ae-table gadia-lines">
          <caption class="ae-sr">
            Niveau d’accès des nouveaux responsables
          </caption>
          <thead>
            <tr>
              <th scope="col">Responsable</th>
              <th scope="col">Élève</th>
              <th scope="col">Niveau dans le fichier</th>
              <th scope="col">Niveau accordé</th>
            </tr>
          </thead>
          <tbody>
            @for (item of items; track item.key) {
              <tr>
                <th scope="row">{{ item.label }}</th>
                <td>{{ item.values.pupil }}</td>
                <td class="ae-muted">{{ nameLevel(item) }}</td>
                <td>
                  <select
                    #level
                    aeInput
                    [attr.aria-label]="'Niveau d’accès de ' + item.label"
                    (change)="answers.answer(item, level.value || null)"
                  >
                    <option value="" [selected]="!choiceOf(item)">
                      À confirmer
                    </option>
                    @for (one of levels; track one[0]) {
                      <option
                        [value]="one[0]"
                        [selected]="choiceOf(item) === one[0]"
                      >
                        {{ one[1] }}
                      </option>
                    }
                  </select>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </ng-template>
  `,
  host: { class: 'flex flex-col gap-2.5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewAccesses {
  protected readonly answers = inject(ImportAnswers);

  readonly shown = input.required<ShownImport>();

  protected readonly counted = counted;
  protected readonly levels = Object.entries(LEVELS);
  protected readonly waiting = computed(() => countWaiting(this.shown()));
  protected readonly proposals = computed(() =>
    this.shown().waitingAccesses.flatMap(({ proposed, count }) =>
      proposed ? [{ level: proposed, name: LEVELS[proposed], count }] : [],
    ),
  );
  protected readonly links = new ItemPages(() => ({
    importId: this.shown().id,
    version: this.shown().fingerprint,
    action: 'add',
    subject: 'link',
  }));

  protected nameLevel({ values }: Item) {
    return values.proposed ? LEVELS[values.proposed] : 'Non indiqué';
  }

  protected choiceOf(item: Item) {
    return this.answers.choiceOf(item, item.values.access);
  }
}
