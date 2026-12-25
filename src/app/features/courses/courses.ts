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
import { Router } from '@angular/router';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeCell,
  AeDataTable,
  AeEmptyState,
  AeInput,
  AeSearchField,
  AeSkeletonRows,
  AeToaster,
  TableColumn,
} from '@gadia/aether-ui';
import { Subscription } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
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

const WITHOUT_TEACHER = 'sans';

/**
 * All the courses of a year. The search is not in the address: it can hold a name.
 */
@Component({
  selector: 'gadia-courses',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeCell,
    AeDataTable,
    AeEmptyState,
    AeInput,
    AeSearchField,
    AeSkeletonRows,
    CourseAction,
    CoursePanel,
    CourseTeachers,
    PageLayout,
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

  readonly yearId = input<string | undefined>(undefined, { alias: 'annee' });
  readonly view = input<string | undefined>(undefined, { alias: 'voir' });

  protected readonly isWide = isWideScreen();
  protected readonly formatHours = formatHours;
  protected readonly withoutTeacher = WITHOUT_TEACHER;
  protected readonly columns = computed<TableColumn[]>(() => [
    { key: 'subject', label: 'Matière', width: '24%' },
    { key: 'groups', label: 'Classes ou groupes', width: '22%' },
    { key: 'hours', label: 'Durée', numeric: true, width: '10%' },
    { key: 'teachers', label: 'Professeurs', width: '30%' },
    ...(this.isOpen() ? [{ key: 'action', label: 'Action' }] : []),
  ]);

  protected readonly year = computed(() => this.years.find(this.yearId()));
  protected readonly isOpen = computed(() => {
    const year = this.year();
    return !!year && year.state !== 'over';
  });
  protected readonly search = signal('');

  /** Null until the first answer */
  protected readonly courses = signal<Course[] | null>(null);
  private readonly refusal = signal<ApiFailure | null>(null);
  protected readonly problem = computed(() => {
    const failure = this.refusal() ?? this.years.failure();
    return failure ? describeFailure(failure) : '';
  });
  protected readonly summary = computed(() => {
    const courses = this.courses();
    if (!courses) return '';
    const missing = courses.filter((course) => this.isMissing(course)).length;
    return [
      counted(courses.length, 'enseignement'),
      missing && this.isOpen() && `${missing} sans professeur`,
    ]
      .filter(Boolean)
      .join(', ');
  });
  protected readonly shown = computed(() => {
    const words = plain(this.search().trim());
    const isGap = this.view() === WITHOUT_TEACHER;
    return (this.courses() ?? []).filter((course) => {
      const names = [
        course.subject.name,
        this.describeGroups(course),
        ...course.teachers.map(({ teacher }) => nameOf(teacher)),
      ];
      return (
        plain(names.join(' ')).includes(words) &&
        (!isGap || this.isMissing(course))
      );
    });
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
        this.load(year);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.years.view(null);
    });
  }

  protected isMissing(course: Course) {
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
    this.pending = this.api
      .call('courses.index', { params: { id: year.id } })
      .subscribe({
        next: (courses) => this.courses.set(courses),
        error: (failure: ApiFailure) => this.refusal.set(failure),
      });
  }

  protected finish(text: string) {
    this.editing.set(null);
    this.toaster.show(text, { tone: 'success' });
    this.load(this.year());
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
