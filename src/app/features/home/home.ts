import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeBadge, AeButton } from '@gadia/aether-ui';

import { Abilities } from '@core/abilities';
import { Session } from '@core/session';
import { formatToday } from '@shared/dates';
import { PageLayout } from '@shared/page-layout';
import { SCHOOL_PAGES } from '@shared/pages';
import { ROLE_NAMES } from '@shared/roles';

import { RecoveryNotice } from './recovery-notice';
import { RoleAlerts } from './role-alerts';

@Component({
  selector: 'gadia-home',
  imports: [
    AeBadge,
    AeButton,
    PageLayout,
    RecoveryNotice,
    RoleAlerts,
    RouterLink,
  ],
  template: `
    <gadia-page-layout>
      @if (session.account(); as account) {
        <div class="ae-pagehead">
          <h1 class="ae-pagehead__title">Bonjour {{ account.firstName }}</h1>
          <p class="ae-body ae-muted">{{ today }}</p>
        </div>
        <gadia-recovery-notice />
        @if (abilities.can('log.read')) {
          <gadia-role-alerts />
        }
        <section class="flex flex-col gap-3" aria-labelledby="shortcuts">
          <h2 id="shortcuts" class="ae-heading">Vos accès</h2>
          <ul class="ae-card ae-card--flush gadia-rows">
            @for (page of pages(); track page.address) {
              <li>
                <div class="gadia-rows__text">
                  <p class="ae-body ae-strong">{{ page.label }}</p>
                  <p class="ae-ui ae-muted">{{ page.detail }}</p>
                </div>
                <a aeButton [routerLink]="page.address">{{ page.button }}</a>
              </li>
            }
            <li>
              <div class="gadia-rows__text">
                <p class="ae-body ae-strong">Mon compte</p>
                <ul class="flex flex-wrap gap-2" aria-label="Mes rôles">
                  @for (role of account.roles; track role) {
                    <li>
                      <ae-badge>{{ names[role] }}</ae-badge>
                    </li>
                  }
                </ul>
              </div>
              <a aeButton routerLink="/compte">Gérer mon compte</a>
            </li>
          </ul>
        </section>
      }
    </gadia-page-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  protected readonly session = inject(Session);
  protected readonly abilities = inject(Abilities);
  protected readonly pages = computed(() =>
    SCHOOL_PAGES.filter(({ isOpen }) => isOpen(this.abilities)),
  );
  protected readonly names = ROLE_NAMES;
  protected readonly today = formatToday();
}
