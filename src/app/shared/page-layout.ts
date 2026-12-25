import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Session } from '@core/session';

import { MainMenu } from './main-menu';
import { MenuDrawer } from './menu-drawer';
import { PersonMenu } from './person-menu';
import { SchoolBrand } from './school-brand';
import { ThemeButton } from './theme-button';
import { isWideScreen } from './wide-screen';

/**
 * Page of somebody who is signed in: the menu on the left, a bar above the content. The whole
 * page scrolls while both stay in place, so that it can still be printed. The menu and the bar
 * have the same size on every page: only the content changes.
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
      <gadia-main-menu
        class="gadia-column"
        [attr.data-density]="barDensity()"
      />
      <div
        class="flex min-w-0 flex-1 flex-col"
        [class.gadia-preparing]="preparing()"
      >
        <header
          class="ae-topbar gadia-topbar"
          [attr.data-density]="barDensity()"
        >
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
        <ng-content select="[gadiaStrip]" />
        <main
          #content
          id="content"
          tabindex="-1"
          [attr.data-density]="isCompact() ? barDensity() : null"
          class="mx-auto flex w-full max-w-[72rem] flex-col gap-5 px-4 pt-6 pb-8 outline-none md:px-6 md:pt-7"
        >
          <ng-content />
        </main>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageLayout {
  /** For the lists of the staff */
  readonly compact = input(false, { transform: booleanAttribute });

  /** The page is about a year to come: its background says so */
  readonly preparing = input(false);

  private readonly session = inject(Session);

  /** Who works all day with lists has smaller texts on every page, so that nothing moves */
  protected readonly isCompact = computed(
    () =>
      this.compact() ||
      this.session
        .account()
        ?.roles.some((role) => role === 'admin' || role === 'school_life'),
  );

  private readonly isWide = isWideScreen();

  /** A phone keeps the usual sizes, made for a finger */
  protected readonly barDensity = computed(() =>
    this.isWide() ? 'compact' : null,
  );
}
