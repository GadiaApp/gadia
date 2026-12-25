import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AeAvatar,
  AeIcon,
  AeMenu,
  AeMenuItem,
  AeMenuLabel,
  AePanelTrigger,
  AeToaster,
} from '@gadia/aether-ui';

import { ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Session } from '@core/session';

/**
 * What the person can do for themselves, behind their initials.
 */
@Component({
  selector: 'gadia-person-menu',
  imports: [
    AeAvatar,
    AeIcon,
    AeMenu,
    AeMenuItem,
    AeMenuLabel,
    AePanelTrigger,
    RouterLink,
  ],
  template: `
    <button class="gadia-person" type="button" [aePanelTrigger]="menu">
      <ae-avatar decorative [name]="name()" />
      <span class="sr-only">Menu de&ngsp;</span>
      <span class="sr-only lg:not-sr-only">{{ name() }}</span>
      <ae-icon class="max-lg:hidden" name="caret-down" size="sm" />
    </button>
    <ae-menu #menu label="Mon menu">
      <div aeMenuLabel>{{ name() }}</div>
      <a aeMenuItem icon="gear" routerLink="/compte">Mon compte</a>
      <button aeMenuItem icon="sign-out" type="button" (click)="signOut()">
        Se déconnecter
      </button>
    </ae-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonMenu {
  private readonly session = inject(Session);
  private readonly toaster = inject(AeToaster);
  private isLeaving = false;

  protected readonly name = computed(() => {
    const account = this.session.account();
    return account ? `${account.firstName} ${account.lastName}` : '';
  });

  protected signOut() {
    if (this.isLeaving) return;
    this.isLeaving = true;
    this.session.signOut().subscribe({
      error: (failure: ApiFailure) => {
        this.isLeaving = false;
        this.toaster.show(
          `Vous êtes toujours connecté. ${describeFailure(failure)}`,
          { tone: 'danger' },
        );
      },
    });
  }
}
