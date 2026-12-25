import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AeNavGroup, AeNavItem, IconName } from '@gadia/aether-ui';

import { Abilities, Action } from '@core/abilities';

import { SchoolBrand } from './school-brand';

interface Entry {
  address: string;
  icon: IconName;
  label: string;

  /** Without it, the page is for everybody */
  action?: Action;
}

const GENERAL: Entry[] = [{ address: '/', icon: 'house', label: 'Accueil' }];

const SCHOOL: Entry[] = [
  {
    address: '/personnes',
    icon: 'users',
    label: 'Personnes',
    action: 'family_account.manage',
  },
];

/**
 * The school, then the pages of the application. Shown in the column of a computer and in the
 * drawer of a phone.
 */
@Component({
  selector: 'gadia-main-menu',
  imports: [AeNavGroup, AeNavItem, RouterLink, RouterLinkActive, SchoolBrand],
  template: `
    <gadia-school-brand class="px-2 pt-2" />
    <nav aria-label="Navigation principale" class="gadia-menu__groups">
      @for (group of groups(); track group.label) {
        <ae-nav-group [label]="group.label">
          @for (entry of group.entries; track entry.address) {
            <a
              #here="routerLinkActive"
              aeNavItem
              routerLinkActive
              [routerLink]="entry.address"
              [routerLinkActiveOptions]="{ exact: entry.address === '/' }"
              [icon]="entry.icon"
              [label]="entry.label"
              [active]="here.isActive"
            ></a>
          }
        </ae-nav-group>
      }
    </nav>
  `,
  host: { class: 'gadia-menu' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainMenu {
  private readonly abilities = inject(Abilities);

  /** The pages of the school have a title only when they follow several other pages */
  protected readonly groups = computed(() => {
    const general = GENERAL.filter(this.isOpen);
    const school = SCHOOL.filter(this.isOpen);
    return general.length > 1
      ? [
          { label: undefined, entries: general },
          { label: 'Établissement', entries: school },
        ].filter(({ entries }) => entries.length)
      : [{ label: undefined, entries: [...general, ...school] }];
  });

  private readonly isOpen = ({ action }: Entry) =>
    !action || this.abilities.can(action);
}
