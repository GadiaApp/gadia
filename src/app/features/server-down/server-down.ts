import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AeButton } from '@gadia/aether-ui';

import { BRAND } from '@core/brand';
import { ServerReport, ServerStatus } from '@core/server-status';
import { School } from '@core/school';
import { Session } from '@core/session';
import { AuthLayout } from '@shared/auth-layout';

const MESSAGES: Record<ServerReport['state'], string> = {
  ready: `${BRAND.name} ne peut pas répondre pour le moment. Réessayez dans un instant.`,
  degraded: `${BRAND.name} est démarré, mais un service ne répond pas. Réessayez dans un instant.`,
  unreachable: 'Le serveur ne répond pas. Vérifiez votre connexion.',
};

/**
 * Shown at the start when nobody can say who is signed in. The address of the page is kept.
 */
@Component({
  selector: 'gadia-server-down',
  imports: [AeButton, AuthLayout],
  template: `
    <gadia-auth-layout heading="Serveur indisponible">
      <p role="status">{{ message() }}</p>
      <button aeButton block [loading]="report() === null" (click)="retry()">
        Réessayer
      </button>
      @if (report()?.version; as version) {
        <p class="text-small text-content-muted">Version {{ version }}</p>
      }
    </gadia-auth-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerDown {
  private readonly status = inject(ServerStatus);
  private readonly session = inject(Session);
  private readonly school = inject(School);

  /** Null while the server has not answered */
  protected readonly report = signal<ServerReport | null>(null);
  protected readonly message = computed(() => {
    const report = this.report();
    return report ? MESSAGES[report.state] : 'Connexion au serveur…';
  });

  constructor() {
    this.look();
  }

  protected retry() {
    this.session.load();
    this.school.load();
    this.look();
  }

  private look() {
    this.report.set(null);
    this.status.load().subscribe((report) => this.report.set(report));
  }
}
