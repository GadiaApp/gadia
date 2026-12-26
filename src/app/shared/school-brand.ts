import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { AeSchool } from '@gadia/aether-ui';

import { Abilities } from '@core/abilities';
import { School } from '@core/school';
import { SchoolYears, yearName } from '@core/school-years';

import { Logo } from './logo';

const LINKING_WORDS = /^(de|du|des|la|le|les|l|d|et|à|au|aux)$/i;

const KINDS_OF_SCHOOL =
  /^(lycée|collège|école|institut|institution|cité|scolaire|général|technologique|professionnel|polyvalent|privé|public)$/i;

/** Two letters at most: "Lycée Jules-Ferry" gives "JF" */
export const initialsOf = (name: string) => {
  const words = name
    .split(/[\s'’-]+/)
    .filter((word) => word && !LINKING_WORDS.test(word));
  const proper = words.filter((word) => !KINDS_OF_SCHOOL.test(word));
  return (proper.length ? proper : words)
    .slice(0, 2)
    .map((word) => [...word][0].toLocaleUpperCase('fr'))
    .join('');
};

/** In rem, for the logo of the application, which is the tallest */
const ROOM = { bar: 2.25, menu: 2.75, menuWithYear: 4.125 };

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
          [detail]="yearLine()"
        />
      } @else {
        <span class="flex flex-col gap-1">
          <gadia-logo class="h-[2rem]" />
          @if (yearLine(); as line) {
            <span class="ae-school__sub leading-[1.25rem]">{{ line }}</span>
          }
        </span>
      }
    }
  `,
  host: {
    class: 'flex min-w-0 items-center',
    '[style.min-height.rem]': 'room()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SchoolBrand {
  /** The bar of a phone has no room for it */
  readonly withYear = input(false, { transform: booleanAttribute });

  protected readonly school = inject(School);
  protected readonly initialsOf = initialsOf;
  private readonly years = inject(SchoolYears);
  private readonly abilities = inject(Abilities);

  /** The menu below must not move when the name of the school arrives */
  protected readonly room = computed(() => {
    if (!this.withYear()) return ROOM.bar;
    return this.yearLine() === undefined ? ROOM.menu : ROOM.menuWithYear;
  });

  /** Blank until the year is known: the menu below must not move when it arrives */
  protected readonly yearLine = computed(() => {
    if (!this.withYear() || !this.abilities.can('structure.view'))
      return undefined;
    const viewed = this.years.viewed();
    return viewed ? yearName(viewed) : '\u00a0';
  });
}
