import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import {
  Event,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  Router,
  RouterOutlet,
} from '@angular/router';
import { AeAppearance, AeToasterOutlet } from '@gadia/aether-ui';

import { BRAND } from '@core/brand';
import { School } from '@core/school';
import { Session } from '@core/session';
import { PageDown } from '@features/page-down/page-down';
import { ServerDown } from '@features/server-down/server-down';
import { injectFocus } from '@shared/focus';
import { ProofDialog } from '@shared/proof-dialog';

@Component({
  selector: 'gadia-root',
  imports: [AeToasterOutlet, PageDown, ProofDialog, RouterOutlet, ServerDown],
  template: `
    @switch (session.state()) {
      @case ('leaving') {}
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
        <gadia-proof-dialog />
        <ae-toaster />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly focus = injectFocus();

  /** The first page is not announced: the browser already does it */
  private lastPath: string | null = null;

  /** Address of the page that could not be downloaded */
  protected readonly missingPage = signal<string | null>(null);

  constructor() {
    inject(AeAppearance);
    inject(Title).setTitle(BRAND.name);
    const start = effect(() => {
      if (this.session.state() === 'unavailable') this.lastPath = '';
      if (this.session.state() !== 'ready') return;
      start.destroy();
      this.router.initialNavigation();
    });
    this.session.load();
    inject(School).load();
    this.router.events
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.follow(event));
  }

  private follow(event: Event) {
    if (event instanceof NavigationError) {
      this.missingPage.set(event.url);
      this.focus('h1');
    }
    if (event instanceof NavigationEnd || event instanceof NavigationSkipped)
      this.missingPage.set(null);
    if (event instanceof NavigationEnd) {
      const path = event.urlAfterRedirects.split(/[?#]/)[0];
      if (this.lastPath !== null && this.lastPath !== path) this.focus('h1');
      this.lastPath = path;
    }
  }
}
