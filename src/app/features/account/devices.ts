import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AeActions,
  AeBadge,
  AeBanner,
  AeButton,
  AeFooter,
  AeModal,
  AeSkeletonRows,
  AeToaster,
} from '@gadia/aether-ui';
import { Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Session } from '@core/session';
import { formatMoment } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { PageSection } from '@shared/page-section';

import { describeDevice } from './device-name';

type Device = Response<'my_account.list_sessions'>[number];

@Component({
  selector: 'gadia-devices',
  imports: [
    AeActions,
    AeBadge,
    AeBanner,
    AeButton,
    PageSection,
    AeFooter,
    AeModal,
    AeSkeletonRows,
  ],
  templateUrl: './devices.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Devices {
  private readonly api = inject(ApiClient);
  private readonly session = inject(Session);
  private readonly toaster = inject(AeToaster);

  private readonly focus = injectFocus();

  /** The button that was used disappears with the next list */
  private hasClosed = false;

  readonly version = input(0);
  readonly closed = output<void>();

  /** Null until the first answer */
  protected readonly devices = signal<Device[] | null>(null);
  protected readonly problem = signal('');
  protected readonly closing = signal<string | null>(null);
  protected readonly confirming = signal(false);
  protected readonly hasOthers = computed(
    () => this.devices()?.some(({ isCurrent }) => !isCurrent) ?? false,
  );
  protected readonly describeDevice = describeDevice;
  protected readonly formatMoment = formatMoment;

  constructor() {
    effect(() => {
      this.version();
      this.load();
    });
  }

  protected load() {
    this.api.call('my_account.list_sessions').subscribe({
      next: (devices) => {
        this.problem.set('');
        this.devices.set(devices);
        if (this.hasClosed) this.focus('h2');
        this.hasClosed = false;
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  /** Two devices can have the same name */
  protected nameButton({ userAgent, lastSeenAt, isCurrent }: Device) {
    const name = describeDevice(userAgent);
    return isCurrent
      ? `Déconnecter cet appareil, ${name}`
      : `Déconnecter ${name}, dernière activité le ${formatMoment(lastSeenAt)}`;
  }

  /** Closing this very device is signing out */
  protected close({ id, isCurrent }: Device) {
    if (this.closing()) return;
    this.closing.set(id);
    const call: Observable<unknown> = isCurrent
      ? this.session.signOut()
      : this.api.call('my_account.close_session', { params: { id } });
    call.subscribe({
      next: () => {
        if (!isCurrent) this.finish('Appareil déconnecté');
      },
      error: (failure: ApiFailure) => {
        if (failure.code === 'E_SESSION_NOT_FOUND')
          this.finish('Cet appareil était déjà déconnecté');
        else this.fail(failure);
      },
    });
  }

  protected closeOthers() {
    if (this.closing()) return;
    this.closing.set('others');
    this.api.call('my_account.close_other_sessions').subscribe({
      next: () => this.finish('Autres appareils déconnectés'),
      error: (failure: ApiFailure) => this.fail(failure),
    });
  }

  private finish(text: string) {
    this.hasClosed = true;
    this.stop();
    this.toaster.show(text);
    this.closed.emit();
  }

  private fail(failure: ApiFailure) {
    this.stop();
    this.toaster.show(describeFailure(failure), { tone: 'danger' });
  }

  private stop() {
    this.closing.set(null);
    this.confirming.set(false);
  }
}
