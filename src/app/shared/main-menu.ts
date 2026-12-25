import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AeNavGroup, AeNavItem } from '@gadia/aether-ui';

import { Abilities } from '@core/abilities';

import { SCHOOL_PAGES } from './pages';
import { SchoolBrand } from './school-brand';

const HOME = { address: '/', icon: 'house', label: 'Accueil' } as const;

/**
 * The school, then the pages of the application. Shown in the column of a computer and in the
 * drawer of a phone.
 */
@Component({
  selector: 'gadia-main-menu',
  imports: [AeNavGroup, AeNavItem, RouterLink, RouterLinkActive, SchoolBrand],
  template: `
    <gadia-school-brand class="px-2 pt-2" />
    <nav aria-label="Navigation principale">
      <ae-nav-group>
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
      </ae-nav-group>
    </nav>
  `,
  host: { class: 'gadia-menu' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainMenu {
  private readonly abilities = inject(Abilities);

  protected readonly entries = computed(() => [
    HOME,
    ...SCHOOL_PAGES.filter(({ isOpen }) => isOpen(this.abilities)),
  ]);
}
