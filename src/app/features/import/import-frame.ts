import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AeActions,
  AeBreadcrumbs,
  AeButton,
  AeEmptyState,
  AeToaster,
} from '@gadia/aether-ui';

import { BrowserPage } from '@core/browser-page';
import { School } from '@core/school';
import { SchoolYear, yearName } from '@core/school-years';
import { PageLayout } from '@shared/page-layout';
import { isWideScreen } from '@shared/wide-screen';

import { ImportSteps, Step } from './import-steps';
import { Source } from './import-texts';

/**
 * What every step of an import has around it. Records are compared side by side: a phone only
 * shows how to go on elsewhere.
 */
@Component({
  selector: 'gadia-import-frame',
  imports: [
    AeActions,
    AeBreadcrumbs,
    AeButton,
    AeEmptyState,
    ImportSteps,
    PageLayout,
    RouterLink,
  ],
  template: `
    <gadia-page-layout compact [preparing]="year()?.state === 'upcoming'">
      <div class="flex flex-col gap-1.5">
        <ae-breadcrumbs [items]="path" />
        <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div class="flex flex-col gap-0.5">
            <h1 class="ae-pagehead__title">Importer</h1>
            <p class="ae-ui ae-muted min-h-[1lh]">{{ place() }}</p>
          </div>
          @if (isWide()) {
            <div class="flex flex-wrap items-center gap-2">
              <ng-content select="[gadiaTools]" />
              <a aeButton variant="quiet" routerLink="/classes"
                >Quitter l’import</a
              >
            </div>
          }
        </div>
      </div>
      @if (isWide()) {
        <gadia-import-steps [current]="step()" [source]="source()" />
        <hr class="ae-divider" />
        <ng-content />
      } @else {
        <ae-empty-state
          heading="Continuez sur un ordinateur"
          icon="desktop"
          tone="neutral"
        >
          L’import demande de comparer des fiches côte à côte. Un écran de
          téléphone est trop petit pour le faire sans erreur.
          <ng-container aeActions>
            <button aeButton variant="primary" icon="copy" (click)="copy()">
              Copier le lien
            </button>
            <a aeButton variant="quiet" routerLink="/classes"
              >Revenir aux classes</a
            >
          </ng-container>
        </ae-empty-state>
      }
    </gadia-page-layout>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportFrame {
  private readonly page = inject(BrowserPage);
  private readonly school = inject(School);
  private readonly toaster = inject(AeToaster);

  readonly step = input.required<Step>();
  readonly source = input.required<Source>();
  readonly year = input<SchoolYear | null>(null);

  protected readonly isWide = isWideScreen();
  protected readonly path = [
    { label: 'Classes et groupes', link: '/classes' },
    { label: 'Importer' },
  ];

  protected place() {
    const year = this.year();
    const name = this.school.identity()?.name;
    if (!year) return '';
    return name
      ? `${name}, année ${yearName(year)}`
      : `Année ${yearName(year)}`;
  }

  protected async copy() {
    const isCopied = await this.page.copy(location.href);
    this.toaster.show(
      isCopied
        ? 'Lien copié.'
        : 'Le navigateur a refusé. Copiez l’adresse de la page.',
      { tone: isCopied ? 'success' : 'warning' },
    );
  }
}
