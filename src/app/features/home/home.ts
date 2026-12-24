import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeBadge, AeButton, AeCard, AeFooter } from '@gadia/aether-ui';

import { Session } from '@core/session';
import { PageLayout } from '@shared/page-layout';
import { ROLE_NAMES } from '@shared/roles';

@Component({
  selector: 'gadia-home',
  imports: [AeBadge, AeButton, AeCard, AeFooter, PageLayout, RouterLink],
  template: `
    <gadia-page-layout>
      @if (session.account(); as account) {
        <h1 class="font-display text-title font-bold">
          Bonjour {{ account.firstName }}
        </h1>
        <ae-card heading="Mon compte">
          <p>{{ account.firstName }} {{ account.lastName }}</p>
          <ul class="flex flex-wrap gap-2" aria-label="Mes rôles">
            @for (role of account.roles; track role) {
              <li>
                <ae-badge tone="accent">{{ names[role] }}</ae-badge>
              </li>
            }
          </ul>
          <a aeFooter aeButton routerLink="/compte">Gérer mon compte</a>
        </ae-card>
      }
    </gadia-page-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  protected readonly session = inject(Session);
  protected readonly names = ROLE_NAMES;
}
