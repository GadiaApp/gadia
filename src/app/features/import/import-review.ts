import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeIcon,
  AeInput,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { Proof } from '@core/proof';
import { Period } from '@shared/dates';
import { counted } from '@shared/texts';

import { ImportAnswers } from './import-answers';
import { describeImportFailure, ShownImport } from './import-texts';
import { ItemPages } from './item-pages';
import { ReviewAbsents } from './review-absents';
import { countWaiting, ReviewAccesses } from './review-accesses';
import { ReviewChoices } from './review-choices';
import { ReviewErrors } from './review-errors';
import { ReviewLines } from './review-lines';
import { countOf, nameSubject, splitBySubject } from './review-texts';

/** They tell that the preview on the screen is no longer the right one */
const OUTDATED = ['E_PREVIEW_CHANGED', 'E_DOUBTS_LEFT'];

/**
 * Fourth step: what the import would do, and what the school has to decide first.
 */
@Component({
  selector: 'gadia-import-review',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeIcon,
    AeInput,
    ReviewAbsents,
    ReviewAccesses,
    ReviewChoices,
    ReviewErrors,
    ReviewLines,
  ],
  providers: [ImportAnswers],
  templateUrl: './import-review.html',
  host: { class: 'flex flex-col gap-6' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportReview implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly destroyed = inject(DestroyRef);
  protected readonly answers = inject(ImportAnswers);

  readonly shown = input.required<ShownImport>();
  readonly year = input.required<Period>();
  readonly refreshed = output<ShownImport>();
  readonly changed = output<void>();
  readonly compared = output<void>();
  readonly returned = output<void>();

  protected readonly counted = counted;
  protected readonly nameSubject = nameSubject;
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly schoolCode = signal('');

  protected readonly counts = computed(() => {
    const { counts } = this.shown();
    return {
      add: countOf(counts, 'add'),
      change: countOf(counts, 'change'),
      absent: countOf(counts, 'absent'),
      choice: countOf(counts, 'doubt', 'conflict'),
      doubt: countOf(counts, 'doubt'),
      error: countOf(counts, 'error'),
      left: countOf(counts, 'note', 'held'),
      link: countOf(
        counts.filter(({ subject }) => subject === 'link'),
        'add',
      ),
    };
  });
  protected readonly summary = computed(() => {
    const { add, change, absent, choice, error } = this.counts();
    return [
      { section: 'ajouts', count: add, name: add > 1 ? 'ajouts' : 'ajout' },
      {
        section: 'ajouts',
        count: change,
        name: change > 1 ? 'changements' : 'changement',
      },
      {
        section: 'absents',
        count: absent,
        name: absent > 1 ? 'absents du fichier' : 'absent du fichier',
      },
      { section: 'verifier', count: choice, name: 'à vérifier' },
      {
        section: 'erreurs',
        count: error,
        name: error > 1 ? 'erreurs' : 'erreur',
      },
    ];
  });
  protected readonly written = computed(() =>
    (['add', 'change'] as const).flatMap((action) =>
      splitBySubject(this.shown().counts, action).map(({ subject, count }) => ({
        action,
        subject,
        heading: `${nameSubject(subject, count)} à ${action === 'add' ? 'ajouter' : 'modifier'}`,
      })),
    ),
  );
  protected readonly left = computed(() =>
    (['held', 'note'] as const).flatMap((action) => {
      const count = countOf(this.shown().counts, action);
      if (!count) return [];
      const text =
        action === 'held'
          ? ['ligne en attente d’une autre', 'lignes en attente d’une autre']
          : ['ligne laissée telle quelle', 'lignes laissées telles quelles'];
      return [{ action, heading: counted(count, text[0], text[1]) }];
    }),
  );
  protected readonly waiting = computed(() => countWaiting(this.shown()));

  protected readonly doubts = new ItemPages(() =>
    this.counts().doubt
      ? {
          importId: this.shown().id,
          version: this.shown().fingerprint,
          action: 'doubt',
        }
      : null,
  );

  protected readonly asksCode = computed(() => {
    const { source, isSchoolKnown } = this.shown();
    return source === 'official' && !isSchoolKnown;
  });
  protected readonly obstacle = computed(() => {
    const open = this.shown().openDoubts;
    if (open)
      return `Décidez d’abord pour ${counted(open, 'personne à vérifier', 'personnes à vérifier')}.`;
    if (this.answers.isBusy()) return 'Gadia met l’aperçu à jour.';
    if (this.asksCode() && !this.schoolCode().trim())
      return 'Recopiez d’abord le code de votre établissement.';
    return '';
  });
  protected readonly applyText = computed(() => {
    const { add, change } = this.counts();
    return add + change
      ? `Appliquer ${counted(add + change, 'modification')}`
      : 'Appliquer l’import';
  });

  constructor() {
    this.answers.refreshed
      .pipe(takeUntilDestroyed())
      .subscribe((shown) => this.refreshed.emit(shown));
    this.answers.lost
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.changed.emit());
    this.destroyed.onDestroy(() => this.answers.close());
  }

  ngOnInit() {
    this.answers.open(this.shown().id);
  }

  protected goTo(event: Event, section: string) {
    event.preventDefault();
    const found = document.getElementById(section);
    found?.scrollIntoView();
    found?.focus({ preventScroll: true });
  }

  protected apply() {
    const { id, fingerprint } = this.shown();
    if (this.sending() || !fingerprint) return;
    this.sending.set(true);
    this.problem.set('');
    const code = this.schoolCode().trim();
    const body = { fingerprint, ...(this.asksCode() && { schoolCode: code }) };
    const call = this.api.call('imports.apply', { params: { id }, body });
    this.proof
      .before(call)
      .pipe(takeUntilDestroyed(this.destroyed))
      .subscribe({
        next: () => this.changed.emit(),
        error: (failure: ApiFailure) => {
          this.sending.set(false);
          if (this.answers.isColleagues(failure)) return;
          this.problem.set(describeImportFailure(failure));
          if (OUTDATED.includes(failure.code)) this.changed.emit();
        },
        complete: () => this.sending.set(false),
      });
  }
}
