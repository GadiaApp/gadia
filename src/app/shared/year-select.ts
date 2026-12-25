import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { Router } from '@angular/router';
import { AeInput } from '@gadia/aether-ui';

import { SchoolYear, SchoolYears, yearName } from '@core/school-years';

const YEAR_STATES = {
  current: 'en cours',
  upcoming: 'en préparation',
  over: 'terminée',
} as const;

/**
 * Chooses the year that a page shows. It goes in the address, except the current one.
 */
@Component({
  selector: 'gadia-year-select',
  imports: [AeInput],
  template: `
    <select
      #field
      aeInput
      aria-label="Année scolaire"
      (change)="choose(field.value)"
    >
      @for (one of years.all(); track one.id) {
        <option [value]="one.id" [selected]="one.id === year().id">
          {{ describe(one) }}
        </option>
      }
    </select>
  `,
  host: { class: 'block w-full md:w-[15rem]' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearSelect {
  private readonly router = inject(Router);
  protected readonly years = inject(SchoolYears);

  readonly year = input.required<SchoolYear>();

  protected describe = (year: SchoolYear) =>
    `${yearName(year)}, ${YEAR_STATES[year.state]}`;

  protected choose(id: string) {
    const annee = id === this.years.current()?.id ? null : id;
    this.router.navigate([], {
      queryParams: { annee, voir: null },
      queryParamsHandling: 'merge',
    });
  }
}
