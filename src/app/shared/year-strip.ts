import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeIcon, AeStrip } from '@gadia/aether-ui';

import { yearName, YearState } from '@core/school-years';

/**
 * Says that the page shows another year than the current one.
 */
@Component({
  selector: 'gadia-year-strip',
  imports: [AeIcon, AeStrip, RouterLink],
  template: `
    @switch (year().state) {
      @case ('upcoming') {
        <ae-strip tone="info" icon="pencil-simple">
          <span
            ><strong>Vous préparez {{ name() }}.</strong> Rien ne change pour
            personne avant la rentrée.
            <a class="gadia-strip-link" [routerLink]="home()"
              >Revenir à l’année en cours</a
            ></span
          >
        </ae-strip>
      }
      @case ('over') {
        <div class="ae-strip gadia-strip-over">
          <ae-icon name="lock-simple" size="sm" />
          <span
            ><strong>L’année {{ name() }} est terminée.</strong> Vous pouvez
            tout consulter, mais plus rien modifier.</span
          >
        </div>
      }
    }
  `,
  host: { role: 'status' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearStrip {
  readonly year = input.required<{ name: string; state: YearState }>();

  /** The page that shows the current year */
  readonly home = input('/classes');

  protected readonly name = computed(() => yearName(this.year()));
}
