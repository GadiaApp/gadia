import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';

import { BRAND } from '@core/brand';
import { ServerReport, ServerStatus } from '@core/server-status';

const MESSAGES: Record<ServerReport['state'], string> = {
  ready: `${BRAND.name} fonctionne.`,
  degraded: `${BRAND.name} est démarré, mais un service ne répond pas.`,
  unreachable: 'Le serveur ne répond pas. Vérifiez votre connexion.',
};

@Component({
  selector: 'gadia-home',
  templateUrl: './home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  private readonly serverStatus = inject(ServerStatus);

  protected readonly name = BRAND.name;

  /** Null while the server has not answered */
  protected readonly report = signal<ServerReport | null>(null);
  protected readonly message = computed(() => {
    const report = this.report();
    return report ? MESSAGES[report.state] : 'Connexion au serveur…';
  });
  protected readonly canRetry = computed(() => {
    const report = this.report();
    return report !== null && report.state !== 'ready';
  });

  constructor() {
    this.load();
  }

  protected load() {
    this.report.set(null);
    this.serverStatus.load().subscribe((report) => this.report.set(report));
  }
}
