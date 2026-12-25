import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {
  AeAppearance,
  AeSegmentedControl,
  ChoiceOption,
  Theme,
} from '@gadia/aether-ui';

import { PageLayout } from '@shared/page-layout';
import { PageSection } from '@shared/page-section';

import { Activity } from './activity';
import { ChangePassword } from './change-password';
import { Devices } from './devices';
import { RecoveryEmailCard } from './recovery-email';
import { SecondStepCard } from './second-step-card';

@Component({
  selector: 'gadia-account',
  imports: [
    Activity,
    PageSection,
    AeSegmentedControl,
    ChangePassword,
    Devices,
    PageLayout,
    RecoveryEmailCard,
    SecondStepCard,
  ],
  template: `
    <gadia-page-layout>
      <h1 class="ae-pagehead__title">Mon compte</h1>
      <gadia-change-password (changed)="refresh()" />
      <gadia-second-step-card [version]="version()" (changed)="refresh()" />
      <gadia-recovery-email [version]="version()" (changed)="refresh()" />
      <gadia-devices [version]="version()" (closed)="refresh()" />
      <gadia-page-section
        heading="Apparence"
        detail="Sur cet appareil seulement."
      >
        <div>
          <ae-segmented-control
            label="Apparence"
            [options]="themes"
            [(value)]="appearance.theme"
          />
        </div>
      </gadia-page-section>
      <gadia-activity [version]="version()" />
    </gadia-page-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPage {
  protected readonly appearance = inject(AeAppearance);
  protected readonly themes: ChoiceOption<Theme>[] = [
    { value: 'system', label: 'Automatique' },
    { value: 'light', label: 'Clair' },
    { value: 'dark', label: 'Sombre' },
  ];

  /** Goes up after each action, to read the lists again */
  protected readonly version = signal(0);

  protected refresh() {
    this.version.update((version) => version + 1);
  }
}
