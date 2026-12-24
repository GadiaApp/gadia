import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeEmptyState,
  AeFooter,
  AeModal,
  AeSegmentedControl,
  ChoiceOption,
} from '@gadia/aether-ui';

import { BrowserPage } from '@core/browser-page';
import { CodeSheets, Sheet } from '@core/code-sheets';
import { describeFailure } from '@core/error-messages';
import { PageLayout } from '@shared/page-layout';
import { listedName, nameOf } from '@shared/person-name';

import { CodeSheet } from './code-sheet';

const LOST =
  'La réponse n’est pas arrivée. Des codes ont peut-être été créés sans être affichés : continuez, ils seront remplacés par de nouveaux.';

/**
 * The codes just made, to print before leaving the page.
 */
@Component({
  selector: 'gadia-codes',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeEmptyState,
    AeFooter,
    AeModal,
    AeSegmentedControl,
    CodeSheet,
    PageLayout,
    RouterLink,
  ],
  templateUrl: './codes.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Codes {
  protected readonly codes = inject(CodeSheets);
  protected readonly page = inject(BrowserPage);
  private readonly router = inject(Router);

  protected readonly views: ChoiceOption<'sheets' | 'list'>[] = [
    { value: 'sheets', label: 'Une feuille par personne' },
    { value: 'list', label: 'Liste par classe, sans les codes' },
  ];
  protected readonly view = signal<'sheets' | 'list'>('sheets');
  protected readonly confirming = signal(false);
  protected readonly nameOf = nameOf;
  protected readonly listedName = listedName;

  protected readonly problem = computed(() => {
    const failure = this.codes.failure();
    if (!failure) return '';
    return failure.kind === 'unreachable' ? LOST : describeFailure(failure);
  });

  protected readonly classes = computed(() => {
    const classes = new Map<string, Sheet[]>();
    for (const sheet of this.codes.sheets()) {
      const name = sheet.classes.join(', ') || 'Sans classe';
      classes.set(name, [...(classes.get(name) ?? []), sheet]);
    }
    return [...classes].map(([name, sheets]) => ({ name, sheets }));
  });

  constructor() {
    this.codes.send();
  }

  protected finish() {
    this.codes.forget();
    this.router.navigateByUrl('/personnes');
  }
}
