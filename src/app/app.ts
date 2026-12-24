import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import {
  NavigationEnd,
  NavigationError,
  Router,
  RouterOutlet,
} from '@angular/router';
import { AeAppearance, AeToasterOutlet } from '@gadia/aether-ui';
import { filter, map, pairwise } from 'rxjs';

import { BRAND } from '@core/brand';
import { Session } from '@core/session';
import { PageDown } from '@features/page-down/page-down';
import { ServerDown } from '@features/server-down/server-down';

const pathOf = (url: string) => url.split(/[?#]/)[0];

@Component({
  selector: 'gadia-root',
  imports: [AeToasterOutlet, PageDown, RouterOutlet, ServerDown],
  template: `
    @switch (session.state()) {
      @case ('loading') {
        <p class="gadia-late p-6 text-center" role="status">
          Connexion au serveur…
        </p>
      }
      @case ('unavailable') {
        <gadia-server-down />
      }
      @case ('ready') {
        @if (missingPage(); as address) {
          <gadia-page-down [address]="address" />
        } @else {
          <router-outlet />
        }
      }
    }
    <ae-toaster />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  /** Address of the page that could not be downloaded */
  protected readonly missingPage = signal<string | null>(null);

  constructor() {
    inject(AeAppearance);
    inject(Title).setTitle(BRAND.name);
    const start = effect(() => {
      if (this.session.state() !== 'ready') return;
      start.destroy();
      this.router.initialNavigation();
    });
    this.session.load();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationError),
        takeUntilDestroyed(),
      )
      .subscribe(({ url }) => {
        this.missingPage.set(url);
        this.announcePage();
      });
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        map(({ urlAfterRedirects }) => pathOf(urlAfterRedirects)),
        pairwise(),
        filter(([before, after]) => before !== after),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.announcePage());
  }

  /**
   * Without a page load, the focus would stay on a link that is gone, and a screen reader
   * would say nothing
   */
  private announcePage() {
    const focus = () => {
      const title = document.querySelector('h1');
      title?.setAttribute('tabindex', '-1');
      title?.focus();
    };
    afterNextRender({ read: focus }, { injector: this.injector });
  }
}
