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
 * Administrators who gave a role to themselves in the last thirty days. They may do so, but not
 * in secret. Without an answer, the home stays as it is: the log says the same thing.
 */
@Component({
  selector: 'gadia-role-alerts',
  imports: [AeBanner],
  template: `
    @if (alerts().length) {
      <ae-banner tone="warning" heading="Rôles pris pour soi-même">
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

  protected describe({ person, role, createdAt }: Alert) {
    const name = ROLE_NAMES[role as keyof typeof ROLE_NAMES] ?? role;
    return `${loggedName(person)} : rôle ${name}, le ${formatMoment(createdAt)}.`;
  }
}
