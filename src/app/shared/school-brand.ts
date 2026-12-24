import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AeSchool } from '@gadia/aether-ui';

import { School } from '@core/school';

import { Logo } from './logo';

const LINKING_WORDS = /^(de|du|des|la|le|les|l|d|et|à|au|aux)$/i;

/** Two letters at most: "Lycée Jules-Ferry" gives "LJ" */
export const initialsOf = (name: string) =>
  name
    .split(/[\s'’-]+/)
    .filter((word) => word && !LINKING_WORDS.test(word))
    .slice(0, 2)
    .map((word) => [...word][0].toLocaleUpperCase('fr'))
    .join('');

/**
 * The school, or the logo of the application while the school has no name.
 */
@Component({
  selector: 'gadia-school-brand',
  imports: [AeSchool, Logo],
  template: `
    @if (school.identity(); as identity) {
      @if (identity.name; as name) {
        <ae-school
          [name]="name"
          [short]="initialsOf(name)"
          [logo]="identity.logo ?? undefined"
        />
      } @else {
        <gadia-logo class="h-[2rem]" />
      }
    }
  `,
  host: { class: 'flex min-h-[2.25rem] min-w-0 items-center' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SchoolBrand {
  protected readonly school = inject(School);
  protected readonly initialsOf = initialsOf;
}
