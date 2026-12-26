import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

import { counted } from '@shared/texts';

import { ShownImport } from './import-texts';
import { ItemPages } from './item-pages';
import { ReviewList } from './review-list';
import { countOf, explainProblem, locate } from './review-texts';

/**
 * The lines left aside, and how to correct them. They disappear with the files.
 */
@Component({
  selector: 'gadia-review-errors',
  imports: [ReviewList],
  template: `
    <div class="flex flex-col gap-0.5">
      <h2 class="ae-heading">{{ heading() }}</h2>
      <p class="ae-ui ae-muted">
        Ces lignes ne seront pas importées. Notez-les avant d’appliquer : cette
        liste est ensuite effacée avec les fichiers. Vous pourrez refaire
        l’import quand vous voulez.
      </p>
    </div>
    <gadia-review-list [list]="errors" [lines]="lines" />
    <ng-template #lines let-items>
      <div class="ae-tablewrap">
        <table class="ae-table gadia-lines">
          <caption class="ae-sr">
            Lignes en erreur
          </caption>
          <thead>
            <tr>
              <th scope="col">Ligne</th>
              <th scope="col">Problème</th>
              <th scope="col">Comment le corriger</th>
            </tr>
          </thead>
          <tbody>
            @for (item of items; track item.key) {
              @let text = explainProblem(item);
              <tr>
                <th scope="row">
                  {{ item.label || 'Sans nom' }}
                  <span class="ae-small ae-muted block">{{
                    locate(item, shown())
                  }}</span>
                </th>
                <td>{{ text.problem }}</td>
                <td>{{ text.remedy }}</td>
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
export class ReviewErrors {
  readonly shown = input.required<ShownImport>();

  protected readonly explainProblem = explainProblem;
  protected readonly locate = locate;
  protected readonly heading = computed(() =>
    counted(countOf(this.shown().counts, 'error'), 'erreur'),
  );
  protected readonly errors = new ItemPages(() => ({
    importId: this.shown().id,
    version: this.shown().fingerprint,
    action: 'error',
  }));
}
