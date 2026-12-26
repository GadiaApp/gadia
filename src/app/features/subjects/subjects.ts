import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AeActions,
  AeBadge,
  AeBanner,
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
import { forkJoin, of, Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { SchoolYears } from '@core/school-years';
import { Course } from '@shared/course-texts';
import { PageLayout } from '@shared/page-layout';
import { nameOf } from '@shared/person-name';
import { counted, plain } from '@shared/texts';
import { isWideScreen } from '@shared/wide-screen';

import { colourName, shorten, Subject, SubjectTeacher } from './subject-list';
import { SavedSubject, SubjectPanel } from './subject-panel';

/** What the page knows. The courses and the teachers are for those who manage classes. */
interface Knowledge {
  subjects: Subject[];
  courses: Course[];
  teachers: SubjectTeacher[];
}

interface Row {
  id: string;
  subject: Subject;
  name: string;
  colour: string;
  count: number;
  teachers: string[];
  isAlone: boolean;
}

/**
 * The subjects of the school, once each: their name, their colour and who can teach them.
 */
@Component({
  selector: 'gadia-subjects',
  imports: [
    AeActions,
    AeBadge,
    AeBanner,
    AeButton,
    AeCell,
    AeDataTable,
    AeEmptyState,
    AeIcon,
    AeInput,
    AeSearchField,
    AeSkeletonRows,
    PageLayout,
    RouterLink,
    SubjectPanel,
  ],
  templateUrl: './subjects.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Subjects {
  private readonly api = inject(ApiClient);
  private readonly toaster = inject(AeToaster);
  private readonly abilities = inject(Abilities);
  private readonly years = inject(SchoolYears);
  protected readonly isWide = isWideScreen();
  protected readonly counted = counted;
  protected readonly shorten = shorten;

  protected readonly year = this.years.current;
  protected readonly canTeach = computed(() =>
    this.abilities.can('class.manage'),
  );
  protected readonly canImport = computed(() =>
    this.abilities.can('import.run'),
  );
  protected readonly columns = computed<TableColumn[]>(() => [
    { key: 'name', label: 'Nom', width: '22%' },
    { key: 'shortName', label: 'Nom court', width: '12%' },
    { key: 'colour', label: 'Couleur', width: '12%' },
    ...(this.canTeach()
      ? [
          { key: 'count', label: 'Enseignements', numeric: true, width: '12%' },
          { key: 'teachers', label: 'Professeurs', width: '20%' },
        ]
      : []),
    { key: 'state', label: 'État', width: '12%' },
    { key: 'action', label: 'Action', width: '10%' },
  ]);

  /** Null until the first answer */
  protected readonly known = signal<Knowledge | null>(null);
  private readonly refusal = signal<ApiFailure | null>(null);
  protected readonly problem = computed(() => {
    const failure = this.refusal() ?? this.years.failure();
    return failure ? describeFailure(failure) : '';
  });

  protected readonly search = signal('');
  protected readonly state = signal('');
  private readonly rows = computed(() => {
    const { subjects, courses, teachers } = this.known() ?? {
      subjects: [],
      courses: [],
      teachers: [],
    };
    return subjects.map((subject): Row => {
      const names = teachers
        .filter(({ subjectIds }) => subjectIds.includes(subject.id))
        .map(nameOf);
      return {
        id: subject.id,
        subject,
        name: subject.name,
        colour: colourName(subject.colour),
        count: courses.filter((one) => one.subject.id === subject.id).length,
        teachers: names,
        isAlone: this.canTeach() && subject.isActive && !names.length,
      };
    });
  });
  protected readonly shown = computed(() => {
    const [text, state] = [plain(this.search().trim()), this.state()];
    return this.rows().filter(
      ({ subject, teachers }) =>
        plain(
          [subject.name, subject.shortName, ...teachers].join(' '),
        ).includes(text) &&
        (!state || subject.isActive === (state === 'active')),
    );
  });

  /** Those that somebody already has to teach */
  protected readonly gaps = computed(() =>
    this.rows().filter(({ isAlone, count }) => isAlone && count),
  );
  protected readonly summary = computed(() => {
    const subjects = this.known()?.subjects;
    if (!subjects) return '';
    if (!subjects.length) return 'Aucune matière';
    const active = subjects.filter(({ isActive }) => isActive).length;
    const closed = subjects.length - active;
    return `${counted(active, 'matière utilisée', 'matières utilisées')}${closed ? `, ${closed} hors service` : ''}`;
  });

  /** What the drawer is open for: null inside is a new subject */
  protected readonly editing = signal<{ subject: Subject | null } | null>(null);

  /** As the last answer describes it: the list can still be reading what was just saved */
  protected readonly edited = computed(() => {
    const subject = this.editing()?.subject ?? null;
    const known = this.known()?.subjects.find(({ id }) => id === subject?.id);
    return known ?? subject;
  });

  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      if (!this.years.all()) return;
      this.year();
      untracked(() => this.load());
    });
    inject(DestroyRef).onDestroy(() => this.pending.unsubscribe());
  }

  protected retry() {
    if (this.years.all()) this.load();
    else this.years.load();
  }

  protected load() {
    this.pending.unsubscribe();
    this.refusal.set(null);
    const year = this.year();
    const canTeach = this.canTeach();
    this.pending = forkJoin({
      subjects: this.api.call('subjects.index'),
      courses:
        canTeach && year
          ? this.api.call('courses.index', { params: { id: year.id } })
          : of([]),
      teachers: canTeach ? this.api.call('subject_teachers.index') : of([]),
    }).subscribe({
      next: (known) => this.known.set(known),
      error: (failure: ApiFailure) => this.refusal.set(failure),
    });
  }

  protected finish({ text }: SavedSubject) {
    this.editing.set(null);
    this.toaster.show(text, { tone: 'success' });
    this.load();
  }

  protected showAll() {
    this.search.set('');
    this.state.set('');
  }
}
