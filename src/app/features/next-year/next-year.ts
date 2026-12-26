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
  AeBreadcrumbs,
  AeButton,
  AeEmptyState,
  AeSkeletonRows,
  AeToaster,
} from '@gadia/aether-ui';
import { Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { SchoolYears, yearName } from '@core/school-years';
import { injectChange } from '@shared/change';
import { formatDay, formatShortDay } from '@shared/dates';
import { PageLayout } from '@shared/page-layout';
import { counted, listed } from '@shared/texts';
import { YearStrip } from '@shared/year-strip';

import { NewYear, NewYearForm } from './new-year-form';
import { isReady, Preparation, YearChecklist } from './year-checklist';
import { findFormer, findNext } from './years';

/**
 * Creates the year to come, then follows what is left to do before its first day.
 */
@Component({
  selector: 'gadia-next-year',
  imports: [
    AeActions,
    AeBanner,
    AeBreadcrumbs,
    AeButton,
    AeEmptyState,
    AeSkeletonRows,
    NewYearForm,
    PageLayout,
    RouterLink,
    YearChecklist,
    YearStrip,
  ],
  templateUrl: './next-year.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NextYear {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly toaster = inject(AeToaster);
  private readonly abilities = inject(Abilities);
  protected readonly years = inject(SchoolYears);
  protected readonly change = injectChange();

  protected readonly isReady = isReady;
  protected readonly yearName = yearName;
  protected readonly formatShortDay = formatShortDay;

  readonly yearId = input<string | undefined>(undefined, { alias: 'annee' });

  /** Null while nothing is being prepared */
  protected readonly year = computed(() =>
    findNext(this.years.all() ?? [], this.yearId()),
  );
  protected readonly former = computed(() =>
    findFormer(this.years.all() ?? [], this.year()),
  );
  protected readonly canCreate = computed(() =>
    this.abilities.can('structure.manage'),
  );

  /** The year whose content is shown: the one that would be copied, before the new one exists */
  private readonly countedId = computed(
    () => (this.year() ?? this.former())?.id ?? null,
  );
  protected readonly state = signal<Preparation | null>(null);
  protected readonly copied = signal('');
  private readonly refusal = signal<ApiFailure | null>(null);
  protected readonly problem = computed(() => {
    const failure = this.refusal() ?? this.years.failure();
    return failure ? describeFailure(failure) : '';
  });

  protected readonly title = computed(() => {
    const year = this.year();
    return year ? `Préparer ${yearName(year)}` : 'Préparer l’année suivante';
  });
  protected readonly path = computed(() => [
    { label: 'Année scolaire', link: '/annee' },
    { label: this.title() },
  ]);
  protected readonly summary = computed(() => {
    const year = this.year();
    if (year) return `Rentrée le ${formatDay(year.startsOn)}`;
    return this.former()
      ? 'L’année n’est pas encore créée. L’année en cours ne change pas.'
      : '';
  });

  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      const viewed = this.year()?.id ?? null;
      const id = this.countedId();
      untracked(() => {
        this.years.view(viewed);
        this.state.set(null);
        this.load(id);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.years.view(null);
    });
  }

  protected retry() {
    if (this.years.all()) this.load(this.countedId());
    else this.years.load();
  }

  private load(id: string | null) {
    this.pending.unsubscribe();
    this.refusal.set(null);
    if (!id) return;
    this.pending = this.api
      .call('next_year.preparation', { params: { id } })
      .subscribe({
        next: (state) => this.state.set(state),
        error: (failure: ApiFailure) => this.refusal.set(failure),
      });
  }

  protected begin({ id, copy }: NewYear) {
    const former = this.former();
    this.copied.set('');
    this.router.navigate([], { queryParams: { annee: id } });
    if (copy && former) return this.copy(id, copy.withCourses, former.id);
    this.copied.set('L’année est créée, sans rien recopier.');
    this.years.load();
  }

  protected copy(id: string, withCourses: boolean, fromId = this.former()?.id) {
    if (!fromId) return;
    const isNew = this.year()?.id !== id;
    const call = this.api.call('next_year.copy', {
      params: { id },
      body: { fromId, withCourses },
    });
    this.change.send(
      call,
      ({ groups, courses }) => {
        const parts = [
          ...(groups
            ? [counted(groups, 'classe ou groupe', 'classes et groupes')]
            : []),
          ...(courses ? [counted(courses, 'enseignement')] : []),
        ];
        const isOne = groups + courses === 1;
        if (parts.length)
          this.copied.set(
            `${listed(parts)} ${isOne ? 'recopié' : 'recopiés'}.`,
          );
        else
          this.toaster.show('Rien à ajouter : tout est déjà recopié.', {
            tone: 'success',
          });
        if (isNew) this.years.load();
        else this.load(id);
      },
      (failure) => {
        if (isNew) this.years.load();
        return describeFailure(failure);
      },
    );
  }
}
