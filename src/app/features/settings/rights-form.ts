import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeSettingRow,
  AeSkeletonRows,
  AeSwitch,
  AeToaster,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { PageSection } from '@shared/page-section';

type Right = Response<'right_settings.index'>[number];

/** Each right that the school can adjust, with what it changes */
const RIGHTS: Record<Right['key'], { label: string; description: string }> = {
  'teacher.pupil.guardians': {
    label: 'Les enseignants voient les responsables de leurs élèves',
    description:
      'Leur nom et comment les joindre, pour leurs classes et leurs groupes seulement. Les coordonnées confidentielles restent cachées.',
  },
};

/**
 * Rights that the school gives or removes. Each one applies at once.
 */
@Component({
  selector: 'gadia-rights-form',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeSettingRow,
    AeSkeletonRows,
    AeSwitch,
    PageSection,
  ],
  template: `
    <gadia-page-section
      heading="Droits"
      detail="Chaque changement s’applique tout de suite et reste dans le journal."
    >
      @if (problem()) {
        <ae-banner tone="danger">
          {{ problem() }}
          @if (!rights()) {
            <button aeActions aeButton size="sm" (click)="load()">
              Réessayer
            </button>
          }
        </ae-banner>
      }
      @if (rights(); as list) {
        @for (right of list; track right.key) {
          <ae-setting-row
            [label]="texts[right.key].label"
            [description]="texts[right.key].description"
          >
            <ae-switch
              [aria-label]="texts[right.key].label"
              [value]="right.isEnabled"
              [disabled]="sending()"
              (valueChange)="adjust(right.key, $event)"
            />
          </ae-setting-row>
        }
      } @else if (!problem()) {
        <ae-skeleton-rows [rows]="1" />
      }
    </gadia-page-section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RightsForm {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly toaster = inject(AeToaster);

  protected readonly texts = RIGHTS;

  /** Null until the first answer */
  protected readonly rights = signal<Right[] | null>(null);
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  constructor() {
    this.load();
  }

  protected load() {
    this.api.call('right_settings.index').subscribe({
      next: (rights) => {
        this.problem.set('');
        this.rights.set(rights);
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  /** The switch goes back when the change is refused, or given up at the proof */
  protected adjust(key: Right['key'], isEnabled: boolean) {
    const change = this.api.call('right_settings.update', {
      params: { key },
      body: { isEnabled },
    });
    let isDone = false;
    this.show(key, isEnabled);
    this.sending.set(true);
    this.problem.set('');
    const finish = () => {
      this.sending.set(false);
      if (!isDone) this.show(key, !isEnabled);
    };
    this.proof.before(change).subscribe({
      next: () => {
        isDone = true;
        this.toaster.show('Réglage enregistré.', { tone: 'success' });
      },
      error: (failure: ApiFailure) => {
        finish();
        this.problem.set(describeFailure(failure));
        if (failure.kind === 'unreachable') this.readAgain();
      },
      complete: finish,
    });
  }

  /** The change may have been made: showing the former state could be wrong */
  private readAgain() {
    this.rights.set(null);
    this.load();
  }

  private show(key: Right['key'], isEnabled: boolean) {
    this.rights.update((rights) =>
      rights!.map((one) => (one.key === key ? { ...one, isEnabled } : one)),
    );
  }
}
