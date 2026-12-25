import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { AeBanner } from '@gadia/aether-ui';

import { ApiClient, Response } from '@core/api-client';
import { formatMoment } from '@shared/dates';
import { loggedName } from '@shared/person-name';
import { ROLE_NAMES } from '@shared/roles';

type Alert = Response<'staff.alerts'>[number];

/**
 * Roles given in the last thirty days, and by whom. An administrator may take one, but not in
 * secret. Without an answer, the home stays as it is: the log says the same thing.
 */
@Component({
  selector: 'gadia-role-alerts',
  imports: [AeBanner],
  template: `
    @if (alerts().length) {
      <ae-banner tone="warning" heading="Rôles donnés depuis 30 jours">
        <ul class="flex flex-col gap-1">
          @for (alert of alerts(); track alert.id) {
            <li>{{ describe(alert) }}</li>
          }
        </ul>
      </ae-banner>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleAlerts {
  protected readonly alerts = signal<Alert[]>([]);

  constructor() {
    inject(ApiClient)
      .call('staff.alerts')
      .subscribe({
        next: (alerts) => this.alerts.set(alerts),
        error: () => {},
      });
  }

  protected describe({ person, actor, byServer, role, createdAt }: Alert) {
    const name = ROLE_NAMES[role as keyof typeof ROLE_NAMES] ?? role;
    const isTaken = actor !== null && actor.id === person?.id;
    const other = byServer ? 'depuis le serveur' : `par ${loggedName(actor)}`;
    const giver = isTaken ? 'pris pour soi-même' : `donné ${other}`;
    return `${loggedName(person)} : rôle ${name}, ${giver}, le ${formatMoment(createdAt)}.`;
  }
}
