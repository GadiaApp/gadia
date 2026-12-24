import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {
  AeAppearance,
  AeCard,
  AeSegmentedControl,
  ChoiceOption,
  Theme,
} from '@gadia/aether-ui';

import { PageLayout } from '@shared/page-layout';

import { Activity } from './activity';
import { ChangePassword } from './change-password';
import { Devices } from './devices';
import { SecondStepCard } from './second-step-card';

@Component({
  selector: 'gadia-account',
  imports: [
    Activity,
    AeCard,
    AeSegmentedControl,
    ChangePassword,
    Devices,
    PageLayout,
    SecondStepCard,
  ],
  template: `
    <gadia-page-layout>
      <h1 class="font-display text-title font-bold">Mon compte</h1>
      <gadia-change-password (changed)="refresh()" />
      <gadia-second-step-card [version]="version()" (changed)="refresh()" />
      <gadia-devices [version]="version()" (closed)="refresh()" />
      <ae-card heading="Apparence">
        <div>
          <ae-segmented-control
            label="Apparence"
            [options]="themes"
            [(value)]="appearance.theme"
          />
        </div>
      </ae-card>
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
