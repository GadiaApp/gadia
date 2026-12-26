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
import { RouterLink } from '@angular/router';
import {
  AeActions,
  AeBanner,
  AeBreadcrumbs,
  AeButton,
  AeCell,
  AeCheckbox,
  AeDataTable,
  AeEmptyState,
  AeField,
  AeIcon,
  AeInput,
  AeSkeletonRows,
  AeToaster,
  TableColumn,
} from '@gadia/aether-ui';
import { concat, forkJoin, last, Observable, Subscription } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { SchoolYears, yearName } from '@core/school-years';
import { describeRefusal } from '@features/class-forms/enrolment-texts';
import { injectChange } from '@shared/change';
import { PageLayout } from '@shared/page-layout';
import { listedName } from '@shared/person-name';
import { counted } from '@shared/texts';
import { isWideScreen } from '@shared/wide-screen';
import { YearStrip } from '@shared/year-strip';

import {
  compareClass,
  FormerClass,
  gatherClasses,
  Placement,
  Target,
} from './placement';
import { findNext } from './years';

/**
 * Gives the pupils their class of the year to come, one present class at a time.
 */
@Component({
  selector: 'gadia-place-pupils',
  imports: [
    AeActions,
    AeBanner,
    AeBreadcrumbs,
    AeButton,
    AeCell,
    AeCheckbox,
    AeDataTable,
    AeEmptyState,
    AeField,
    AeIcon,
    AeInput,
    AeSkeletonRows,
    PageLayout,
    RouterLink,
    YearStrip,
  ],
  templateUrl: './place-pupils.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlacePupils {
  private readonly api = inject(ApiClient);
  private readonly toaster = inject(AeToaster);
  protected readonly years = inject(SchoolYears);
  protected readonly change = injectChange();
  protected readonly isWide = isWideScreen();
  protected readonly counted = counted;
  protected readonly listedName = listedName;
  protected readonly columns: TableColumn[] = [
    { key: 'name', label: 'Élève', width: '58%' },
    { key: 'next', label: 'Classe de la rentrée', width: '35%' },
  ];

  readonly yearId = input<string | undefined>(undefined, { alias: 'annee' });

  protected readonly year = computed(() =>
    findNext(this.years.all() ?? [], this.yearId()),
  );
  protected readonly path = computed(() => {
    const year = this.year();
    return [
      { label: 'Année scolaire', link: '/annee' },
      {
        label: year ? `Préparer ${yearName(year)}` : 'Préparer',
        link: '/annee/preparer',
      },
      { label: 'Placer les élèves' },
    ];
  });

  /** Null until the first answer */
  protected readonly placements = signal<Placement[] | null>(null);
  protected readonly targets = signal<Target[]>([]);
  private readonly levelIds = signal<string[]>([]);
  private readonly refusal = signal<ApiFailure | null>(null);
  protected readonly problem = computed(() => {
    const failure = this.refusal() ?? this.years.failure();
    return failure ? describeFailure(failure) : '';
  });

  protected readonly classes = computed(() =>
    gatherClasses(this.placements() ?? [], this.levelIds()),
  );
  private readonly shownId = signal<string | null>(null);
  protected readonly shown = computed(() => {
    const classes = this.classes();
    return (
      classes.find(({ id }) => id === this.shownId()) ??
      classes.find(({ toPlace }) => toPlace > 0) ??
      classes.at(0) ??
      null
    );
  });
  protected readonly isLastLevel = computed(() => {
    const { levelId, toPlace } = this.shown() ?? { levelId: null, toPlace: 0 };
    return !!levelId && toPlace > 0 && levelId === this.levelIds().at(-1);
  });

  protected readonly chosenIds = signal<string[]>([]);
  protected readonly chosen = computed(() => {
    const ids = new Set(this.chosenIds());
    return (this.shown()?.pupils ?? []).filter(({ id }) => ids.has(id));
  });
  protected readonly targetId = signal('');
  protected readonly target = computed(() =>
    this.targets().find(({ id }) => id === this.targetId()),
  );

  /** Those who are not in the class already */
  protected readonly moving = computed(() =>
    this.chosen().filter(({ nextClass }) => nextClass?.id !== this.targetId()),
  );
  protected readonly effect = computed(() => {
    const target = this.target();
    return target && compareClass(target, this.targets(), this.moving().length);
  });
  protected readonly reason = computed(() => {
    if (!this.chosen().length) return 'Cochez au moins un élève.';
    if (!this.target()) return 'Choisissez une classe de la rentrée.';
    return this.moving().length ? '' : 'Ces élèves y sont déjà.';
  });

  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      const id = this.year()?.id ?? null;
      untracked(() => {
        this.years.view(id);
        this.placements.set(null);
        this.load(id);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.years.view(null);
    });
  }

  protected retry() {
    if (this.years.all()) this.load(this.year()?.id ?? null);
    else this.years.load();
  }

  private load(id: string | null) {
    this.pending.unsubscribe();
    this.refusal.set(null);
    if (!id) return;
    const params = { id };
    this.pending = forkJoin({
      placements: this.api.call('enrolments.placements', { params }),
      overview: this.api.call('groups.overview', { params }),
      levels: this.api.call('levels.index'),
    }).subscribe({
      next: ({ placements, overview, levels }) => {
        this.levelIds.set(levels.map((level) => level.id));
        this.targets.set(
          overview.groups.filter(({ kind }) => kind === 'class'),
        );
        this.placements.set(placements);
      },
      error: (failure: ApiFailure) => this.refusal.set(failure),
    });
  }

  protected describeLeft = ({ toPlace }: FormerClass) =>
    toPlace ? `${toPlace} à placer` : 'tous placés';

  protected show(id: string) {
    this.shownId.set(id);
    this.chosenIds.set([]);
    this.targetId.set('');
    this.change.problem.set('');
  }

  protected chooseLeft() {
    const left = this.shown()?.pupils.filter(({ nextClass }) => !nextClass);
    this.chosenIds.set((left ?? []).map(({ id }) => id));
  }

  protected chooseAll(isChosen: boolean) {
    const pupils = isChosen ? (this.shown()?.pupils ?? []) : [];
    this.chosenIds.set(pupils.map(({ id }) => id));
  }

  protected toggle(id: string, isChosen: boolean) {
    this.chosenIds.update((ids) => {
      const others = ids.filter((one) => one !== id);
      return isChosen ? [...others, id] : others;
    });
  }

  /** The class stays on the screen, even once everybody has a place */
  protected place() {
    const [year, target, pupils] = [this.year(), this.target(), this.moving()];
    if (!year || !target || this.reason()) return;
    this.shownId.set(this.shown()?.id ?? null);
    this.change.send(
      this.moveAll(pupils, target.id, year.startsOn),
      () => {
        this.chosenIds.set([]);
        this.targetId.set('');
        this.toaster.show(
          `${counted(pupils.length, 'élève')} en ${target.name} à la rentrée. Vous pouvez encore changer d’avis.`,
          { tone: 'success' },
        );
        this.load(year.id);
      },
      (failure) => {
        this.load(year.id);
        return describeRefusal(failure, pupils);
      },
    );
  }

  /** Those who already have a place leave it, class by class */
  private moveAll(pupils: Placement[], toId: string, on: string) {
    const byPlace = new Map<string | null, string[]>();
    for (const { id, nextClass } of pupils) {
      const from = nextClass?.id ?? null;
      byPlace.set(from, [...(byPlace.get(from) ?? []), id]);
    }
    const calls: Observable<null>[] = [...byPlace].map(([fromId, pupilIds]) =>
      fromId
        ? this.api.call('enrolments.change_class', {
            body: { fromId, toId, pupilIds, on },
          })
        : this.api.call('enrolments.enrol', {
            params: { id: toId },
            body: { pupilIds, from: on },
          }),
    );
    return concat(...calls).pipe(last(null, null));
  }
}
