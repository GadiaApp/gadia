import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeBadge, AeButton, AeCard, AeFooter } from '@gadia/aether-ui';

import { Abilities } from '@core/abilities';
import { Session } from '@core/session';
import { PageLayout } from '@shared/page-layout';
import { ROLE_NAMES } from '@shared/roles';

@Component({
  selector: 'gadia-home',
  imports: [AeBadge, AeButton, AeCard, AeFooter, PageLayout, RouterLink],
  template: `
    <gadia-page-layout>
      @if (session.account(); as account) {
        <div class="flex flex-col gap-1">
          <h1 class="font-display text-title font-bold">Tableau de bord</h1>
          <p class="text-content-muted">Bonjour {{ account.firstName }}</p>
        </div>
        <div class="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-8">
          <ae-card class="xl:col-span-3" heading="Mon compte">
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
          @if (abilities.can('family_account.manage')) {
            <ae-card class="xl:col-span-3" heading="Personnes">
              <p>
                Retrouvez un élève ou un responsable, et imprimez les codes
                d’une classe.
              </p>
              <a aeFooter aeButton routerLink="/personnes">Ouvrir la liste</a>
            </ae-card>
          }
        </div>
      }
    </gadia-page-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  protected readonly session = inject(Session);
  protected readonly abilities = inject(Abilities);
  protected readonly names = ROLE_NAMES;
}
