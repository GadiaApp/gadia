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
  AeCell,
  AeDataTable,
  AeEmptyState,
  AeIcon,
  AeInput,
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
import { CourseTeachers } from '@shared/course-teachers';
import { Course, hasNoTeacher } from '@shared/course-texts';
import { PageLayout } from '@shared/page-layout';
import { nameOf } from '@shared/person-name';
import { counted, formatHours, listed, plain } from '@shared/texts';
import { isWideScreen } from '@shared/wide-screen';
import { YearSelect } from '@shared/year-select';
import { YearStrip } from '@shared/year-strip';

import { CoursePanel } from '../course-panel/course-panel';
import { LevelHours } from './level-hours';
import { SavedSubject, SubjectForm } from './subject-form';
import { SubjectTeachers } from './subject-teachers';

const WITHOUT_TEACHER = 'sans';
const RETIRED = 'retirees';

type Subject = Response<'subjects.index'>[number];

/** "3 classes et 1 groupe", without what there is none of */
function describePlaces(groups: Course['groups']) {
  const classes = groups.filter(({ kind }) => kind === 'class').length;
  const others = groups.length - classes;
  const parts = [
    ...(classes ? [counted(classes, 'classe')] : []),
    ...(others ? [counted(others, 'groupe')] : []),
  ];
  return listed(parts) || 'Aucune classe';
}

/** A subject, with the classes that follow it this year and those who teach it */
interface TaughtSubject {
  id: string;
  name: string;
  colour: number;
  isActive: boolean;
  courses: Course[];
  places: string;
  teachers: string;
  missing: number;
}

/**
 * The subjects of the school, once each, then who teaches one of them in each class. The
 * search is not in the address: it can hold a name.
 */
@Component({
  selector: 'gadia-courses',
  imports: [
    AeActions,
    AeBanner,
    AeBreadcrumbs,
    AeButton,
    AeCell,
    AeDataTable,
    AeEmptyState,
    AeIcon,
    AeInput,
    AeSearchField,
    AeSkeletonRows,
    CourseAction,
    CoursePanel,
    CourseTeachers,
    LevelHours,
    PageLayout,
    RouterLink,
    SubjectForm,
    SubjectTeachers,
    YearSelect,
    YearStrip,
  ],
  templateUrl: './courses.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Courses {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly toaster = inject(AeToaster);
  private readonly years = inject(SchoolYears);
  private readonly abilities = inject(Abilities);

  readonly yearId = input<string | undefined>(undefined, { alias: 'annee' });
  readonly subjectId = input<string | undefined>(undefined, {
    alias: 'matiere',
  });
  readonly view = input<string | undefined>(undefined, { alias: 'voir' });

  protected readonly isWide = isWideScreen();
  protected readonly formatHours = formatHours;
  protected readonly withoutTeacher = WITHOUT_TEACHER;
  protected readonly retired = RETIRED;
  protected readonly counted = counted;
  protected readonly subjectColumns: TableColumn[] = [
    { key: 'name', label: 'Matière', width: '24%' },
    { key: 'places', label: 'Classes et groupes', width: '20%' },
    { key: 'teachers', label: 'Professeurs', width: '34%' },
    { key: 'missing', label: 'Ce qui manque' },
  ];
  protected readonly columns = computed<TableColumn[]>(() => [
    { key: 'groups', label: 'Classe ou groupe', width: '28%' },
    { key: 'hours', label: 'Durée', numeric: true, width: '12%' },
    { key: 'teachers', label: 'Professeurs', width: '42%' },
    ...(this.isOpen() ? [{ key: 'action', label: 'Action' }] : []),
  ]);

  protected readonly year = computed(() => this.years.find(this.yearId()));
  protected readonly isOpen = computed(() => {
    const year = this.year();
    return !!year && year.state !== 'over';
  });
  protected readonly search = signal('');

  protected readonly canManage = computed(() =>
    this.abilities.can('structure.manage'),
  );
  private readonly subjects = signal<Subject[]>([]);

  /** Null until the first answer */
  private readonly courses = signal<Course[] | null>(null);
  private readonly refusal = signal<ApiFailure | null>(null);
  protected readonly problem = computed(() => {
    const failure = this.refusal() ?? this.years.failure();
    return failure ? describeFailure(failure) : '';
  });

  /** Null until the first answer */
  private readonly all = computed<TaughtSubject[] | null>(() => {
    const courses = this.courses();
    if (!courses) return null;
    return this.subjects().map((subject) => this.gather(subject, courses));
  });

  /** A subject no longer in use stays while it is taught */
  protected readonly taught = computed(
    () =>
      this.all()?.filter(
        ({ courses, isActive }) => courses.length || isActive,
      ) ?? null,
  );
  protected readonly hasRetired = computed(() =>
    this.subjects().some(({ isActive }) => !isActive),
  );
  protected readonly open = computed(
    () => this.all()?.find(({ id }) => id === this.subjectId()) ?? null,
  );
  protected readonly path = computed(() => [
    { label: 'Enseignements', link: '/enseignements' },
    { label: this.open()?.name ?? '' },
  ]);
  protected readonly summary = computed(() => {
    const [taught, open] = [this.taught(), this.open()];
    if (!taught) return '';
    const missing = (open ? [open] : taught).reduce(
      (total, subject) => total + subject.missing,
      0,
    );
    return [
      open ? open.places : counted(taught.length, 'matière'),
      missing && `${counted(missing, 'enseignement')} sans professeur`,
    ]
      .filter(Boolean)
      .join(', ');
  });
  protected readonly shown = computed(() => {
    const words = plain(this.search().trim());
    const isGap = this.view() === WITHOUT_TEACHER;
    const list =
      this.view() === RETIRED
        ? this.all()?.filter(({ isActive }) => !isActive)
        : this.taught();
    return (list ?? []).filter(({ name, courses, teachers, missing }) => {
      const places = courses.map((course) => this.describeGroups(course));
      return (
        plain([name, teachers, ...places].join(' ')).includes(words) &&
        (!isGap || missing > 0)
      );
    });
  });

  /** Those whose hours can be set, or the one that is open */
  protected readonly timed = computed(() => {
    const open = this.open();
    return (open ? [open] : (this.taught() ?? [])).filter(
      ({ courses }) => courses.length,
    );
  });
  protected readonly isTiming = signal(false);

  /** What the window of a subject is open for */
  protected readonly describing = signal<{ subject: Subject | null } | null>(
    null,
  );

  /** Follows the list: the window can open before the last change comes back */
  protected readonly described = computed(() => {
    const subject = this.describing()?.subject ?? null;
    return this.subjects().find(({ id }) => id === subject?.id) ?? subject;
  });

  /** What the panel is open for */
  protected readonly editing = signal<{ course: Course | null } | null>(null);

  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      const year = this.year();
      untracked(() => {
        this.years.view(year?.id ?? null);
        this.courses.set(null);
        this.editing.set(null);
        this.isTiming.set(false);
        this.describing.set(null);
        this.load(year);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.years.view(null);
    });
  }

  private gather(
    { id, name, colour, isActive }: Subject,
    all: Course[],
  ): TaughtSubject {
    const courses = all
      .filter(({ subject }) => subject.id === id)
      .sort((a, b) => this.compare(a, b));
    const groups = new Map(
      courses.flatMap((course) => course.groups.map((one) => [one.id, one])),
    );
    const names = courses.flatMap(({ teachers }) =>
      teachers.map(({ teacher }) => nameOf(teacher)),
    );
    return {
      id,
      name,
      colour,
      isActive,
      courses,
      places: describePlaces([...groups.values()]),
      teachers: listed([...new Set(names)]),
      missing: this.isOpen()
        ? courses.filter((course) => this.isMissing(course)).length
        : 0,
    };
  }

  private compare(one: Course, other: Course) {
    return this.describeGroups(one).localeCompare(
      this.describeGroups(other),
      'fr',
      { numeric: true },
    );
  }

  private isMissing(course: Course) {
    const year = this.year();
    return !!year && hasNoTeacher(course, year);
  }

  protected describeGroups = ({ groups }: Course) =>
    listed(groups.map(({ name }) => name));

  protected retry() {
    if (this.years.all()) this.load(this.year());
    else this.years.load();
  }

  private load(year: SchoolYear | null) {
    this.pending.unsubscribe();
    this.refusal.set(null);
    if (!year) return;
    this.pending = forkJoin({
      subjects: this.api.call('subjects.index'),
      courses: this.api.call('courses.index', { params: { id: year.id } }),
    }).subscribe({
      next: ({ subjects, courses }) => {
        this.subjects.set(subjects);
        this.courses.set(courses);
      },
      error: (failure: ApiFailure) => this.refusal.set(failure),
    });
  }

  protected finish(text: string) {
    this.isTiming.set(false);
    this.editing.set(null);
    this.toaster.show(text, { tone: 'success' });
    this.load(this.year());
  }

  protected describe(id: string | null) {
    const subject = this.subjects().find((one) => one.id === id) ?? null;
    this.describing.set({ subject });
  }

  protected finishSubject({ id, text }: SavedSubject) {
    this.describing.set(null);
    this.router.navigate([], {
      queryParams: { matiere: id },
      queryParamsHandling: 'merge',
    });
    this.finish(text);
  }

  protected filter(voir: string | null) {
    this.router.navigate([], {
      queryParams: { voir: voir || null },
      queryParamsHandling: 'merge',
    });
  }

  protected clear() {
    this.search.set('');
    this.filter(null);
  }
}
