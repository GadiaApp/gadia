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
  AeEmptyState,
  AeSkeletonRows,
  AeToaster,
} from '@gadia/aether-ui';
import { forkJoin, Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import {
  SchoolYear,
  SchoolYears,
  yearName,
  YearState,
} from '@core/school-years';
import { formatDay } from '@shared/dates';
import { PageLayout } from '@shared/page-layout';
import { listed } from '@shared/texts';
import { isWideScreen } from '@shared/wide-screen';
import { YearSelect } from '@shared/year-select';
import { YearStrip } from '@shared/year-strip';

import {
  Level,
  modelName,
  PlanDraft,
  PlanModel,
  proposePlan,
  sortPlans,
  YearDetails,
} from './calendar';
import { ClosureList } from './closure-list';
import { LevelList } from './level-list';
import { TermPlanCard } from './term-plan-card';
import { YearForm } from './year-form';
import { YearTimeline } from './year-timeline';

const STATES: Record<YearState, string> = {
  current: 'En cours',
  upcoming: 'En préparation',
  over: 'Terminée',
};

/** The current year first, then the ones to come */
const RANKS: YearState[] = ['current', 'upcoming', 'over'];

const MODELS: { value: PlanModel; label: string }[] = [
  { value: 'trimesters', label: 'Créer des trimestres' },
  { value: 'semesters', label: 'Créer des semestres' },
];

/**
 * The calendar of a year: its terms, the days without lessons, and the levels of the school.
 */
@Component({
  selector: 'gadia-school-year',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeEmptyState,
    AeSkeletonRows,
    ClosureList,
    LevelList,
    PageLayout,
    RouterLink,
    TermPlanCard,
    YearForm,
    YearSelect,
    YearStrip,
    YearTimeline,
  ],
  templateUrl: './school-year.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SchoolYearPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly toaster = inject(AeToaster);
  private readonly abilities = inject(Abilities);
  protected readonly years = inject(SchoolYears);
  protected readonly isWide = isWideScreen();

  readonly yearId = input<string | undefined>(undefined, { alias: 'annee' });

  private readonly shownId = computed(
    () => this.years.find(this.yearId())?.id ?? null,
  );
  protected readonly year = computed(() => this.years.find(this.shownId()));
  protected readonly choices = computed(() =>
    [...(this.years.all() ?? [])]
      .sort((a, b) => RANKS.indexOf(a.state) - RANKS.indexOf(b.state))
      .map((year) => ({
        id: year.id,
        name: yearName(year),
        state: STATES[year.state],
      })),
  );
  protected readonly canManage = computed(() =>
    this.abilities.can('structure.manage'),
  );
  protected readonly canChange = computed(() => {
    const year = this.year();
    return !!year && year.state !== 'over' && this.canManage();
  });

  protected readonly summary = computed(() => {
    const year = this.year();
    if (year)
      return `Du ${formatDay(year.startsOn)} au ${formatDay(year.endsOn)}`;
    return this.years.all() ? 'Aucune année n’est encore créée' : '';
  });

  /** Follows the year that is being prepared, or begins the next one */
  protected readonly preparation = computed(() => {
    const year = this.year();
    if (!year || !this.abilities.can('class.manage')) return null;
    if (year.state === 'upcoming')
      return { label: 'Suivre la préparation', yearId: year.id, isMain: true };
    const isAlone = this.years
      .all()
      ?.every(({ state }) => state !== 'upcoming');
    return year.state === 'current' && isAlone && this.canManage()
      ? { label: 'Préparer l’année suivante', yearId: null, isMain: false }
      : null;
  });

  /** Null until the first answer */
  protected readonly details = signal<YearDetails | null>(null);
  protected readonly levels = signal<Level[]>([]);
  private readonly refusal = signal<ApiFailure | null>(null);
  protected readonly problem = computed(() => {
    const failure = this.refusal() ?? this.years.failure();
    return failure ? describeFailure(failure) : '';
  });

  protected readonly isCorrecting = signal(false);

  /** The plan that is being written, new or not */
  protected readonly draft = signal<PlanDraft | null>(null);

  /** The plans as they will be once the draft is saved: a level follows one at a time */
  protected readonly plans = computed<PlanDraft[]>(() => {
    const [saved, draft] = [this.details()?.termPlans ?? [], this.draft()];
    if (!draft) return saved;
    const others = saved.map((plan) =>
      plan.id === draft.id
        ? draft
        : {
            ...plan,
            levelIds: plan.levelIds.filter(
              (id) => !draft.levelIds.includes(id),
            ),
          },
    );
    return draft.id ? others : [...others, draft];
  });
  protected readonly alone = computed(() => {
    const followed = new Set(this.plans().flatMap(({ levelIds }) => levelIds));
    return this.levels().filter(({ id }) => !followed.has(id));
  });
  protected readonly aloneTitle = computed(() => {
    const names = this.alone().map(({ name }) => name);
    return `${listed(names)} ${names.length > 1 ? 'n’ont' : 'n’a'} pas de découpage`;
  });

  /** The usual plans that the year does not have yet */
  protected readonly missingModels = computed(() => {
    const names = this.plans().map(({ name }) => name.toLowerCase());
    return MODELS.filter(
      ({ value }) => !names.includes(modelName(value).toLowerCase()),
    );
  });

  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      const id = this.shownId();
      untracked(() => {
        this.years.view(id);
        this.details.set(null);
        this.draft.set(null);
        this.isCorrecting.set(false);
        this.load(id);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.years.view(null);
    });
  }

  protected retry() {
    if (this.years.all()) this.load(this.shownId());
    else this.years.load();
  }

  private load(id: SchoolYear['id'] | null) {
    this.pending.unsubscribe();
    this.refusal.set(null);
    if (!id) return;
    this.pending = forkJoin({
      details: this.api.call('school_years.show', { params: { id } }),
      levels: this.api.call('levels.index'),
    }).subscribe({
      next: ({ details, levels }) => {
        this.levels.set(levels);
        this.details.set({
          ...details,
          termPlans: sortPlans(details.termPlans, levels),
        });
      },
      error: (failure: ApiFailure) => this.refusal.set(failure),
    });
  }

  protected choose(id: string) {
    const annee = id === this.years.current()?.id ? null : id;
    this.router.navigate([], { queryParams: { annee } });
  }

  protected propose(model: PlanModel) {
    const details = this.details();
    if (!details) return;
    const levelIds = this.alone().map(({ id }) => id);
    this.draft.set(proposePlan(model, details, levelIds));
  }

  protected finish(text: string) {
    if (text) this.toaster.show(text, { tone: 'success' });
    this.load(this.shownId());
  }

  /** The other pages know the years too */
  protected finishYear(text: string) {
    this.isCorrecting.set(false);
    this.years.load();
    this.finish(text);
  }
}
