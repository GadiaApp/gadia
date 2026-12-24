import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MainMenu } from './main-menu';
import { MenuDrawer } from './menu-drawer';
import { PersonMenu } from './person-menu';
import { SchoolBrand } from './school-brand';
import { ThemeButton } from './theme-button';

/**
 * Page of somebody who is signed in: the menu on the left, a bar above the content. The whole
 * page scrolls while both stay in place, so that it can still be printed.
 */
@Component({
  selector: 'gadia-page-layout',
  imports: [
    MainMenu,
    MenuDrawer,
    PersonMenu,
    RouterLink,
    SchoolBrand,
    ThemeButton,
  ],
  template: `
    <a
      class="gadia-skip"
      href="#content"
      (click)="$event.preventDefault(); content.focus()"
      >Aller au contenu</a
    >
    <div class="flex min-h-dvh">
      <gadia-main-menu class="gadia-column" />
      <div class="flex min-w-0 flex-1 flex-col">
        <header class="ae-topbar gadia-topbar">
          <gadia-menu-drawer class="lg:hidden" />
          <a
            routerLink="/"
            class="flex min-w-0 text-content no-underline lg:hidden"
            ><gadia-school-brand
          /></a>
          <div class="ml-auto flex flex-none items-center gap-2">
            <gadia-theme-button />
            <gadia-person-menu />
          </div>
        </header>
        <main
          #content
          id="content"
          tabindex="-1"
          class="mx-auto flex w-full max-w-[72rem] flex-col gap-6 px-4 py-6 outline-none md:px-6"
        >
          <ng-content />
        </main>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageLayout {}
