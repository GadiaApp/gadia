import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AeButton, AeToaster } from '@gadia/aether-ui';

import { ApiFailure } from '@core/api-client';
import { BRAND } from '@core/brand';
import { describeFailure } from '@core/error-messages';
import { Session } from '@core/session';

/**
 * Page of somebody who is signed in: the header, then the content.
 */
@Component({
  selector: 'gadia-page-layout',
  imports: [AeButton, RouterLink, RouterLinkActive],
  template: `
    <a
      class="gadia-skip"
      href="#content"
      (click)="$event.preventDefault(); content.focus()"
      >Aller au contenu</a
    >
    <header
      class="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-1"
    >
      <a
        routerLink="/"
        class="mr-auto flex min-h-11 items-center font-display text-subheading font-bold text-content no-underline"
        >{{ name }}</a
      >
      @if (session.account(); as account) {
        <a
          aeButton
          variant="quiet"
          icon="user-circle"
          routerLink="/compte"
          routerLinkActive
          ariaCurrentWhenActive="page"
        >
          <span class="max-sm:sr-only">Mon compte</span>
        </a>
      }
      <button
        aeButton
        variant="quiet"
        icon="sign-out"
        [loading]="leaving()"
        (click)="signOut()"
      >
        <span class="max-sm:sr-only">Se déconnecter</span>
      </button>
    </header>
    <main
      #content
      id="content"
      tabindex="-1"
      class="mx-auto flex max-w-[56rem] flex-col gap-6 px-4 py-6 outline-none"
    >
      <ng-content />
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageLayout {
  protected readonly session = inject(Session);
  private readonly toaster = inject(AeToaster);
  protected readonly name = BRAND.name;
  protected readonly leaving = signal(false);

  protected signOut() {
    this.leaving.set(true);
    this.session.signOut().subscribe({
      error: (failure: ApiFailure) => {
        this.leaving.set(false);
        this.toaster.show(
          `Vous êtes toujours connecté. ${describeFailure(failure)}`,
          { tone: 'danger' },
        );
      },
    });
  }
}
