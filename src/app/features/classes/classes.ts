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
  AeCell,
  AeDataTable,
  AeEmptyState,
  AeIcon,
  AeInput,
  AeModal,
  AeSearchField,
  AeSkeletonRows,
  AeToaster,
  TableColumn,
} from '@gadia/aether-ui';
import { forkJoin, Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { SchoolYear, SchoolYears } from '@core/school-years';
import { CourseAction } from '@shared/course-action';
import { Course, hasNoTeacher } from '@shared/course-texts';
import { formatDay } from '@shared/dates';
import { PageLayout } from '@shared/page-layout';
import { listedName } from '@shared/person-name';
import { counted, formatHours, listed, plain } from '@shared/texts';
import { isWideScreen } from '@shared/wide-screen';
import { YearSelect } from '@shared/year-select';
import { YearStrip } from '@shared/year-strip';

import { Done } from '../class-forms/enrolment-texts';
import { CoursePanel } from '../course-panel/course-panel';
import { GroupForm, SavedGroup } from '../class-forms/group-form';
import { byFormerClass, FormerClass } from '@features/class-forms/former-class';
import { JoinGroup } from '../class-forms/join-group';
import {
  countKinds,
  describeHeads,
  describeMissing,
  findNamesakes,
  ListedGroup,
} from './class-texts';

const KINDS = { classe: 'class', groupe: 'group' } as const;

const NO_LEVEL = { id: '', name: 'Sans niveau' };

type Filter = 'annee' | 'niveau' | 'type' | 'voir';

/**
 * The classes and groups of a year, by level, and what they still need. The filters are in the
 * address, except the search: it can hold a name.
 */
@Component({
  selector: 'gadia-classes',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeCell,
    AeDataTable,
    AeEmptyState,
    AeIcon,
    AeInput,
    AeModal,
    AeSearchField,
    AeSkeletonRows,
    CourseAction,
    CoursePanel,
    GroupForm,
    FormerClass,
    JoinGroup,
    PageLayout,
    RouterLink,
    YearSelect,
    YearStrip,
  ],
  templateUrl: './classes.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Classes {
  private readonly api = inject(ApiClient);
  private readonly abilities = inject(Abilities);
  private readonly router = inject(Router);
  private readonly toaster = inject(AeToaster);
  protected readonly years = inject(SchoolYears);
  protected readonly canManageYear = computed(() =>
    this.abilities.can('structure.manage'),
  );

  readonly yearId = input<string | undefined>(undefined, { alias: 'annee' });
  readonly levelId = input<string | undefined>(undefined, { alias: 'niveau' });
  readonly kind = input<string | undefined>(undefined, { alias: 'type' });
  readonly view = input<string | undefined>(undefined, { alias: 'voir' });

  protected readonly isWide = isWideScreen();
  protected readonly columns: TableColumn[] = [
    { key: 'name', label: 'Nom', width: '22%' },
    { key: 'pupils', label: 'Effectif', numeric: true, width: '10%' },
    { key: 'heads', label: 'Professeur principal', width: '23%' },
    { key: 'courses', label: 'Enseignements', numeric: true, width: '15%' },
    { key: 'missing', label: 'Ce qui manque', width: '30%' },
  ];
  protected readonly pupilColumns: TableColumn[] = [
    { key: 'name', label: 'Élève' },
    { key: 'birthDate', label: 'Né le' },
    { key: 'groups', label: 'Groupes ou classe actuelle' },
    { key: 'place', label: 'Action' },
  ];
  protected readonly courseColumns: TableColumn[] = [
    { key: 'subject', label: 'Matière' },
    { key: 'groups', label: 'Classe ou groupe' },
    { key: 'hours', label: 'Durée' },
    { key: 'teacher', label: 'Action' },
  ];
  protected readonly counted = counted;
  protected readonly countKinds = countKinds;
  protected readonly describeHeads = describeHeads;
  protected readonly describeMissing = describeMissing;
  protected readonly formatDay = formatDay;
  protected readonly formatHours = formatHours;
  protected readonly listed = listed;
  protected readonly listedName = listedName;

  protected readonly search = signal('');
  protected readonly levels = signal<Response<'levels.index'>>([]);
  protected readonly overview = signal<Response<'groups.overview'> | null>(
    null,
  );
  private readonly unplaced = signal<Response<'enrolments.unplaced'>>([]);
  private readonly courses = signal<Response<'courses.index'>>([]);
  private readonly refusal = signal<ApiFailure | null>(null);

  protected readonly year = computed(() => this.years.find(this.yearId()));
  protected readonly problem = computed(() => {
    const failure = this.refusal() ?? this.years.failure();
    return failure ? describeFailure(failure) : '';
  });

  protected readonly gaps = computed(() => {
    const year = this.year();
    const courses = year
      ? this.courses().filter((course) => hasNoTeacher(course, year))
      : [];
    return { pupils: this.unplaced(), courses };
  });
  protected readonly shownGap = computed(() => {
    const { pupils, courses } = this.gaps();
    if (this.view() === 'eleves' && pupils.length) return 'pupils';
    if (this.view() === 'enseignements' && courses.length) return 'courses';
    return null;
  });

  protected readonly sections = computed(() => {
    const words = plain(this.search().trim());
    const kind = KINDS[this.kind() as keyof typeof KINDS];
    const matches = (group: ListedGroup) =>
      (!this.levelId() || group.level?.id === this.levelId()) &&
      (!kind || group.kind === kind) &&
      plain(`${group.name} ${describeHeads(group)}`).includes(words);
    const groups = this.overview()?.groups.filter(matches) ?? [];
    return [...this.levels(), NO_LEVEL]
      .map((level) => ({
        ...level,
        groups: groups.filter((one) => (one.level?.id ?? '') === level.id),
      }))
      .filter((section) => section.groups.length);
  });

  protected readonly waiting = byFormerClass(this.unplaced);
  protected readonly namesakes = computed(() =>
    findNamesakes(this.waiting.shown()),
  );

  protected readonly importYear = computed(() => {
    const year = this.year();
    return year && year.state !== 'over' && this.abilities.can('import.run')
      ? year
      : null;
  });
  protected readonly canCreate = computed(() => {
    const year = this.year();
    return (
      !!year && year.state !== 'over' && this.abilities.can('class.manage')
    );
  });
  protected readonly creating = signal(false);
  protected readonly names = computed(
    () => this.overview()?.groups.map(({ name }) => name) ?? [],
  );
  protected readonly edited = signal<Course | null>(null);
  protected readonly placed = signal<Response<'enrolments.unplaced'>>([]);

  private pending = new Subscription();

  constructor() {
    effect(() => {
      const year = this.year();
      untracked(() => {
        this.years.view(year?.id ?? null);
        this.overview.set(null);
        this.unplaced.set([]);
        this.courses.set([]);
        this.load(year);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.years.view(null);
    });
  }

  protected retry() {
    if (this.years.all()) this.load(this.year());
    else this.years.load();
  }

  protected openGroup({ id, text }: SavedGroup) {
    this.creating.set(false);
    this.toaster.show(text, { tone: 'success' });
    this.router.navigate(['/classes', id]);
  }

  protected finish({ text }: Done) {
    this.placed.set([]);
    this.edited.set(null);
    this.toaster.show(text, { tone: 'success' });
    this.load(this.year());
  }

  /** What was asked about another year is forgotten: a slow answer cannot come after */
  private load(year: SchoolYear | null) {
    this.pending.unsubscribe();
    this.pending = new Subscription();
    this.refusal.set(null);
    if (!year) return;
    const params = { id: year.id };
    const error = (failure: ApiFailure) => this.refusal.set(failure);
    this.pending.add(
      forkJoin({
        levels: this.api.call('levels.index'),
        overview: this.api.call('groups.overview', { params }),
      }).subscribe({
        next: ({ levels, overview }) => {
          this.levels.set(levels);
          this.overview.set(overview);
        },
        error,
      }),
    );
    if (year.state === 'over') return;
    if (this.abilities.can('pupil.enrol'))
      this.pending.add(
        this.api
          .call('enrolments.unplaced', { params })
          .subscribe({ next: (pupils) => this.unplaced.set(pupils), error }),
      );
    if (this.abilities.can('class.manage'))
      this.pending.add(
        this.api
          .call('courses.index', { params })
          .subscribe({ next: (courses) => this.courses.set(courses), error }),
      );
  }

  protected filter(name: Filter, value: string | null) {
    this.router.navigate([], {
      queryParams: { [name]: value || null },
      queryParamsHandling: 'merge',
    });
  }

  protected clear() {
    this.search.set('');
    this.router.navigate([], {
      queryParams: { niveau: null, type: null },
      queryParamsHandling: 'merge',
    });
  }
}
