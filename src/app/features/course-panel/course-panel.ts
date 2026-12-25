import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  AeActions,
  AeAvatar,
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeFooter,
  AeIcon,
  AeIconButton,
  AeInput,
  AeModal,
  AeTag,
} from '@gadia/aether-ui';
import { forkJoin, map, Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { SchoolYear, yearName } from '@core/school-years';
import { Course, describeFound, FoundTeacher } from '@shared/course-texts';
import { dayWithin, formatSpan, today } from '@shared/dates';
import { readHours, writeHours } from '@shared/hours';
import { NameSearch } from '@shared/name-search';
import { listedName, nameOf } from '@shared/person-name';
import { listed } from '@shared/texts';

import {
  describeRole,
  Member,
  placeInYear,
  readTeam,
  writeTeam,
} from './course-draft';

type Group = Course['groups'][number];
type Search = 'teacher' | 'substitute';

/**
 * Creates or changes a course: what is taught, to whom, by whom and when. It is open as long
 * as it is in the page.
 */
@Component({
  selector: 'gadia-course-panel',
  imports: [
    AeActions,
    AeAvatar,
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeFooter,
    AeIcon,
    AeIconButton,
    AeInput,
    AeModal,
    AeTag,
    NameSearch,
  ],
  templateUrl: './course-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoursePanel {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);

  readonly year = input.required<SchoolYear>();

  /** Null to create one */
  readonly course = input<Course | null>(null);

  /** The class from which it is created */
  readonly firstGroup = input<Group | null>(null);

  /** The subject from which it is created */
  readonly firstSubjectId = input('');

  /** Gives the sentence that says what is done */
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly nameOf = nameOf;
  protected readonly listedName = listedName;

  /** The version that is being changed */
  private readonly base = linkedSignal(() => this.course());
  protected readonly subjectId = linkedSignal(
    () => this.base()?.subject.id ?? this.firstSubjectId(),
  );
  protected readonly groups = linkedSignal<Group[]>(() => {
    const first = this.firstGroup();
    return this.base()?.groups ?? (first ? [first] : []);
  });
  protected readonly hours = linkedSignal(() =>
    writeHours(this.base()?.weeklyMinutes ?? null),
  );
  protected readonly team = linkedSignal<Member[]>(() => {
    const base = this.base();
    return base ? readTeam(base, this.year()) : [];
  });
  protected readonly search = linkedSignal<Search | null>(() =>
    this.base()?.teachers.length === 0 ? 'teacher' : null,
  );

  /** What a colleague saved meanwhile */
  protected readonly newer = signal<Response<'courses.show'> | null>(null);
  protected readonly isDeleting = signal(false);
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  private readonly subjects = signal<Response<'subjects.index'>>([]);
  private readonly allGroups = signal<Group[]>([]);

  protected readonly heading = computed(
    () => this.base()?.subject.name ?? 'Créer un enseignement',
  );
  protected readonly subtitle = computed(() => {
    const base = this.base();
    if (!base)
      return 'Il existe même sans professeur : vous le choisirez plus tard si besoin.';
    const names = listed(base.groups.map(({ name }) => name));
    return `${names && `${names}, `}année ${yearName(this.year())}`;
  });
  protected readonly offeredSubjects = computed(() =>
    this.subjects().filter(
      ({ id, isActive }) => isActive || id === this.base()?.subject.id,
    ),
  );
  protected readonly offeredGroups = computed(() => {
    const chosen = new Set(this.groups().map(({ id }) => id));
    return this.allGroups().filter(({ id }) => !chosen.has(id));
  });
  protected readonly isWithoutTeacher = computed(() =>
    this.team().every(({ isOver }) => isOver),
  );
  protected readonly newcomers = computed(() =>
    listed(
      this.team()
        .filter(({ isNew }) => isNew)
        .map(({ person }) => nameOf(person)),
    ),
  );

  /** Guardians and former pupils, whom nobody should choose by mistake */
  protected readonly unusual = computed(() =>
    this.team().flatMap(({ person, origin }) =>
      origin
        ? [
            `${nameOf(person)} est ${origin === 'guardian' ? 'parent d’élève' : 'un ancien élève'}`,
          ]
        : [],
    ),
  );
  protected readonly isConfirmed = linkedSignal({
    source: () => this.unusual().join(),
    computation: () => false,
  });

  /** Stays true: closing the search does not make the page read them again */
  private readonly hasSearched = linkedSignal<boolean, boolean>({
    source: () => this.search() !== null,
    computation: (isOpen, previous) => isOpen || !!previous?.value,
  });

  /** Teachers of the subject */
  private readonly colleagues = signal<FoundTeacher[]>([]);
  protected readonly suggested = computed(() => {
    const whole = this.wholeYear();
    return this.colleagues().filter(({ id }) => !whole.has(id));
  });
  private readonly wholeYear = computed(
    () =>
      new Set(
        this.team()
          .filter(({ isWhole }) => isWhole)
          .map(({ person }) => person.id),
      ),
  );
  protected readonly periods = computed(() => {
    const [team, year] = [this.team(), this.year()];
    if (team.every(({ isWhole }) => isWhole)) return [];
    return team.map((member) => {
      const [from, until] = [
        member.startsOn || year.startsOn,
        member.endsOn || year.endsOn,
      ];
      const span = formatSpan(from, until);
      return {
        ...placeInYear(member, year),
        name: nameOf(member.person),
        isWhole: member.isWhole,
        text: `D${span.slice(1)}`,
      };
    });
  });

  /** The history tells who had access to whom: what was taught stays */
  protected readonly canDelete = computed(() => {
    const base = this.base();
    return !!base && base.teachers.every(({ startsOn }) => startsOn >= today());
  });

  constructor() {
    effect(() => {
      const { id } = this.year();
      untracked(() => this.readChoices(id));
    });
    effect((onCleanup) => {
      const id = this.hasSearched() ? this.subjectId() : '';
      this.colleagues.set([]);
      if (!id) return;
      const reading = this.api
        .call('subject_teachers.show', { params: { id } })
        .subscribe({
          next: (teachers) => this.colleagues.set(teachers),
          error: () => this.colleagues.set([]),
        });
      onCleanup(() => reading.unsubscribe());
    });
  }

  private readChoices(id: string) {
    forkJoin({
      subjects: this.api.call('subjects.index'),
      overview: this.api.call('groups.overview', { params: { id } }),
    }).subscribe({
      next: ({ subjects, overview }) => {
        this.subjects.set(subjects);
        this.allGroups.set(overview.groups);
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected roleOf = (member: Member) =>
    describeRole(member, this.team(), this.year());

  protected addGroup(id: string) {
    const group = this.allGroups().find((one) => one.id === id);
    if (group) this.groups.update((groups) => [...groups, group]);
  }

  protected removeGroup(id: string) {
    this.groups.update((groups) => groups.filter((one) => one.id !== id));
  }

  /** Nobody can teach the same course twice on the same day */
  protected readonly findTeachers = (search: string) => {
    const whole = this.wholeYear();
    return this.api
      .call('teachers.index', { query: { search } })
      .pipe(map((people) => people.filter(({ id }) => !whole.has(id))));
  };

  protected readonly describeTeacher = describeFound;

  protected addMember({
    id,
    firstName,
    lastName,
    isNew,
    origin,
  }: FoundTeacher) {
    const isWhole = this.search() === 'teacher';
    const { startsOn } = this.year();
    const member: Member = {
      person: { id, firstName, lastName },
      isWhole,
      isOver: false,
      isNew,
      origin,
      startsOn: isWhole ? startsOn : dayWithin(this.year()),
      endsOn: '',
    };
    this.team.update((team) => [...team, member]);
    this.search.set(null);
  }

  protected removeMember(at: number) {
    this.team.update((team) => team.filter((_, index) => index !== at));
  }

  protected changeDates(
    at: number,
    dates: Partial<Pick<Member, 'startsOn' | 'endsOn'>>,
  ) {
    this.team.update((team) =>
      team.map((one, index) => (index === at ? { ...one, ...dates } : one)),
    );
  }

  protected showNewer() {
    this.base.set(this.newer());
    this.newer.set(null);
  }

  private findMistake() {
    if (!this.subjectId()) return 'Choisissez une matière.';
    if (!this.groups().length)
      return 'Choisissez au moins une classe ou un groupe.';
    if (readHours(this.hours()) === undefined)
      return 'Écrivez la durée en heures, par exemple 1,5, ou laissez-la vide.';
    const team = this.team();
    if (team.some(({ startsOn }) => !startsOn))
      return 'Choisissez le premier jour du remplaçant.';
    if (team.some(({ startsOn, endsOn }) => endsOn && endsOn < startsOn))
      return 'Le dernier jour est avant le premier.';
    if (this.unusual().length && !this.isConfirmed())
      return 'Confirmez d’abord le choix du professeur.';
    return '';
  }

  protected save() {
    if (this.sending()) return;
    this.problem.set(this.findMistake());
    if (this.problem()) return;
    const base = this.base();
    const body = {
      subjectId: this.subjectId(),
      groupIds: this.groups().map(({ id }) => id),
      weeklyMinutes: readHours(this.hours()) ?? null,
      teachers: writeTeam(this.team()),
    };
    const names = this.newcomers();
    const code = names && ` Demandez un nouveau code pour ${names}.`;
    if (base)
      return this.send(
        this.api.call('courses.update', {
          params: { id: base.id },
          body: { ...body, version: base.version },
        }),
        `L’enseignement est enregistré.${code}`,
      );
    this.send(
      this.api.call('courses.create', {
        params: { id: this.year().id },
        body,
      }),
      `L’enseignement est créé.${code}`,
    );
  }

  protected remove() {
    const base = this.base();
    if (!base || this.sending()) return;
    this.problem.set('');
    this.send(
      this.api.call('courses.remove', { params: { id: base.id } }),
      'L’enseignement est supprimé.',
    );
  }

  private send(change: Observable<unknown>, text: string) {
    this.sending.set(true);
    this.proof.before(change).subscribe({
      next: () => this.saved.emit(text),
      error: (failure: ApiFailure) => {
        const base = this.base();
        if (failure.code === 'E_CHANGED_MEANWHILE' && base)
          return this.readNewer(base.id);
        this.refuse(failure);
      },
      complete: () => this.sending.set(false),
    });
  }

  private readNewer(id: string) {
    this.api.call('courses.show', { params: { id } }).subscribe({
      next: (course) => {
        this.newer.set(course);
        this.sending.set(false);
      },
      error: (failure: ApiFailure) => this.refuse(failure),
    });
  }

  private refuse(failure: ApiFailure) {
    this.sending.set(false);
    this.problem.set(describeFailure(failure));
  }
}
