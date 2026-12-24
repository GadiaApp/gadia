import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AeNavItem, IconName } from '@gadia/aether-ui';

import { SchoolBrand } from './school-brand';

interface Entry {
  address: string;
  icon: IconName;
  label: string;
}

const ENTRIES: Entry[] = [{ address: '/', icon: 'house', label: 'Accueil' }];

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
      @for (entry of entries; track entry.address) {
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
  protected readonly entries = ENTRIES;
}
