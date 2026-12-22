import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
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

  /** The button stays while trying again: removing it would lose the keyboard focus */
  protected readonly retrying = signal(false);
  protected readonly canRetry = computed(() => {
    const report = this.report();
    return this.retrying() || (report !== null && report.state !== 'ready');
  });

  private readonly status =
    viewChild.required<ElementRef<HTMLElement>>('status');

  constructor() {
    this.load();
  }

  protected retry() {
    if (this.retrying()) return;
    this.retrying.set(true);
    this.load();
  }

  private load() {
    this.report.set(null);
    this.serverStatus.load().subscribe((report) => {
      if (this.retrying() && report.state === 'ready')
        this.status().nativeElement.focus();
      this.report.set(report);
      this.retrying.set(false);
    });
  }
}
