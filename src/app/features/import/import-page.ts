import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeProgress,
  AeSkeletonRows,
} from '@gadia/aether-ui';
import { filter, Subscription, switchMap, take, timer } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
import { BrowserPage } from '@core/browser-page';
import { Proof } from '@core/proof';
import { SchoolYears } from '@core/school-years';

import { ImportColumns } from './import-columns';
import { ImportFiles } from './import-files';
import { ImportFrame } from './import-frame';
import { ImportResult } from './import-result';
import { ImportReview } from './import-review';
import { Step } from './import-steps';
import { describeImportFailure, ShownImport } from './import-texts';

const POLL_MS = 2000;

const REVIEW = 4;
const RESULT = 5;

/** What the person chose to look at again */
type Part = 'files' | 'columns' | 'review';

const STEPS: Record<Part, Step> = { files: 2, columns: 3, review: REVIEW };

/**
 * One import, at the step where it is. Its files stay on the server: anybody who has the right
 * can continue it.
 */
@Component({
  selector: 'gadia-import-page',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeProgress,
    AeSkeletonRows,
    ImportColumns,
    ImportFiles,
    ImportFrame,
    ImportResult,
    ImportReview,
    RouterLink,
  ],
  templateUrl: './import-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportPage {
  private readonly api = inject(ApiClient);
  private readonly page = inject(BrowserPage);
  private readonly proof = inject(Proof);
  private readonly router = inject(Router);
  private readonly years = inject(SchoolYears);

  readonly id = input.required<string>();

  protected readonly shown = signal<ShownImport | null>(null);
  protected readonly problem = signal('');
  protected readonly sending = signal(false);
  private readonly part = signal<Part | null>(null);

  protected readonly year = computed(() =>
    this.years.find(this.shown()?.yearId),
  );
  protected readonly canGiveUp = computed(() =>
    ['draft', 'checking', 'ready'].includes(this.shown()?.state ?? ''),
  );
  protected readonly step = computed<Step>(() => {
    const shown = this.shown();
    if (!shown) return 2;
    if (shown.state === 'applying' || shown.state === 'applied') return RESULT;
    if (shown.state === 'checking') return REVIEW;
    const part = this.part();
    if (part) return STEPS[part];
    if (shown.state === 'ready')
      return shown.failure === 'APPLY_FAILED' ? RESULT : REVIEW;
    return shown.source === 'csv' && shown.files.length ? 3 : 2;
  });

  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      this.id();
      untracked(() => {
        this.shown.set(null);
        this.part.set(null);
        this.load();
      });
    });
    effect(() => this.years.view(this.year()?.id ?? null));
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.years.view(null);
    });
  }

  protected load() {
    this.pending.unsubscribe();
    const params = { id: this.id() };
    this.pending = this.api.call('imports.show', { params }).subscribe({
      next: (shown) => {
        this.problem.set('');
        this.shown.set(shown);
        if (shown.state === 'checking' || shown.state === 'applying')
          this.follow(shown);
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeImportFailure(failure)),
    });
  }

  protected look(part: Part) {
    this.part.set(part);
  }

  /** Somebody who has just added a file can have others to add */
  protected refresh() {
    this.part.set('files');
    this.load();
  }

  /** Back to what the files hold, or to what each column means */
  protected changeFiles() {
    this.look(this.shown()?.source === 'csv' ? 'columns' : 'files');
  }

  /** The preview after new answers, without leaving the page */
  protected renew(shown: ShownImport) {
    this.part.set(shown.state === 'ready' ? 'review' : null);
    this.shown.set(shown);
  }

  /** The import has begun, or its preview is no longer the right one */
  protected reload() {
    this.part.set(null);
    this.load();
  }

  /** The columns come before the comparison, except for the official files */
  protected leaveFiles() {
    if (this.shown()?.source === 'csv') {
      this.part.set('columns');
      this.load();
    } else this.check();
  }

  protected check() {
    if (this.sending()) return;
    this.sending.set(true);
    this.problem.set('');
    const params = { id: this.id() };
    this.api.call('imports.check', { params }).subscribe({
      next: () => {
        this.sending.set(false);
        this.part.set(null);
        this.load();
      },
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeImportFailure(failure));
      },
    });
  }

  protected giveUp() {
    const isSure = this.page.ask(
      'Abandonner cet import ? Ses fichiers et les réponses déjà données seront effacés. Rien ne change dans l’établissement.',
    );
    if (!isSure || this.sending()) return;
    this.sending.set(true);
    const params = { id: this.id() };
    this.proof.before(this.api.call('imports.cancel', { params })).subscribe({
      next: () => this.router.navigateByUrl('/classes/importer'),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeImportFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }

  /** Asks for the state only: it says nothing of anybody, and leaves no line in the log */
  private follow({ id, state: former }: ShownImport) {
    this.pending = timer(POLL_MS, POLL_MS)
      .pipe(
        switchMap(() => this.api.call('imports.state', { params: { id } })),
        filter(({ state }) => state !== former),
        take(1),
      )
      .subscribe({
        next: () => this.load(),
        error: (failure: ApiFailure) =>
          this.problem.set(describeImportFailure(failure)),
      });
  }
}
