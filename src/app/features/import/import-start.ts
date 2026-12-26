import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import {
  AeActions,
  AeBadge,
  AeBanner,
  AeButton,
  AeIcon,
  AeSkeletonRows,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { BrowserPage } from '@core/browser-page';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { SchoolYears, yearName } from '@core/school-years';
import { formatDay } from '@shared/dates';
import { nameOf } from '@shared/person-name';

import { ImportFrame } from './import-frame';
import {
  CSV_KINDS,
  describeImportFailure,
  isOpen,
  Source,
} from './import-texts';

type ListedImport = Response<'imports.index'>[number];

/**
 * First step: where the files come from. A school has one import at a time.
 */
@Component({
  selector: 'gadia-import-start',
  imports: [
    AeActions,
    AeBadge,
    AeBanner,
    AeButton,
    AeIcon,
    AeSkeletonRows,
    ImportFrame,
    RouterLink,
  ],
  templateUrl: './import-start.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportStart {
  private readonly api = inject(ApiClient);
  private readonly page = inject(BrowserPage);
  private readonly proof = inject(Proof);
  private readonly router = inject(Router);
  private readonly years = inject(SchoolYears);
  private readonly destroyed = inject(DestroyRef);

  readonly yearId = input<string | undefined>(undefined, { alias: 'annee' });

  protected readonly year = computed(() => this.years.find(this.yearId()));
  protected readonly isOver = computed(() => this.year()?.state === 'over');
  protected readonly source = signal<Source>('official');
  protected readonly imports = signal<ListedImport[] | null>(null);
  protected readonly unfinished = computed(() => this.imports()?.find(isOpen));
  protected readonly sending = signal(false);
  private readonly refusal = signal('');
  protected readonly problem = computed(() => {
    const failure = this.years.failure();
    return this.refusal() || (failure ? describeFailure(failure) : '');
  });

  protected readonly templates = Object.entries(CSV_KINDS).map(
    ([kind, name]) => ({ name, address: `/api/import-templates/${kind}` }),
  );
  protected readonly yearName = yearName;

  constructor() {
    this.load();
    effect(() => this.years.view(this.year()?.id ?? null));
    this.destroyed.onDestroy(() => this.years.view(null));
  }

  protected retry() {
    if (!this.years.all()) this.years.load();
    this.load();
  }

  protected load() {
    this.refusal.set('');
    this.api
      .call('imports.index')
      .pipe(takeUntilDestroyed(this.destroyed))
      .subscribe({
        next: (imports) => this.imports.set(imports),
        error: (failure: ApiFailure) =>
          this.refusal.set(describeImportFailure(failure)),
      });
  }

  protected start() {
    const year = this.year();
    if (this.sending() || !year) return;
    this.sending.set(true);
    this.refusal.set('');
    const body = { yearId: year.id, source: this.source() };
    this.proof.before(this.api.call('imports.create', { body })).subscribe({
      next: ({ id }) => this.router.navigate(['/classes/importer', id]),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.refusal.set(describeImportFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }

  protected giveUp({ id }: ListedImport) {
    const isSure = this.page.ask(
      'Abandonner cet import ? Ses fichiers et les réponses déjà données seront effacés. Rien ne change dans l’établissement.',
    );
    if (!isSure || this.sending()) return;
    this.sending.set(true);
    const params = { id };
    this.proof.before(this.api.call('imports.cancel', { params })).subscribe({
      next: () => this.load(),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.refusal.set(describeImportFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }

  protected describe({ author, createdAt }: ListedImport) {
    return `${nameOf(author)} a commencé un import le ${formatDay(createdAt.slice(0, 10))}.`;
  }
}
