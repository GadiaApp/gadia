import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AeNavItem, IconName } from '@gadia/aether-ui';

import { Abilities, Action } from '@core/abilities';

import { SchoolBrand } from './school-brand';

interface Entry {
  address: string;
  icon: IconName;
  label: string;

  /** Without it, the page is for everybody */
  action?: Action;
}

const ENTRIES: Entry[] = [
  { address: '/', icon: 'house', label: 'Accueil' },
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
  imports: [AeNavItem, RouterLink, RouterLinkActive, SchoolBrand],
  template: `
    <gadia-school-brand class="px-2" />
    <nav aria-label="Navigation principale" class="ae-navgroup">
      @for (entry of entries(); track entry.address) {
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
    </nav>
  `,
  host: { class: 'gadia-menu' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainMenu {
  private readonly abilities = inject(Abilities);
  protected readonly entries = computed(() =>
    ENTRIES.filter(({ action }) => !action || this.abilities.can(action)),
  );
}
