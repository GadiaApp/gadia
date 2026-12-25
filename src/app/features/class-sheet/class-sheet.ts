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
import { NgTemplateOutlet } from '@angular/common';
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
  AeSkeletonRows,
  AeTabPanel,
  AeTabs,
  TableColumn,
} from '@gadia/aether-ui';
import { Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { BrowserPage } from '@core/browser-page';
import { describeFailure } from '@core/error-messages';
import { SchoolYears, yearName } from '@core/school-years';
import { Course, describeTeachers, hasNoTeacher } from '@shared/course-texts';
import { formatShortDay } from '@shared/dates';
import { PageLayout } from '@shared/page-layout';
import { listedName, nameOf } from '@shared/person-name';
import { counted, formatHours, listed } from '@shared/texts';
import { isWideScreen } from '@shared/wide-screen';
import { YearStrip } from '@shared/year-strip';

type Sheet = Response<'groups.show'>;
type Pupil = Sheet['pupils'][number];

const COURSES_TAB = 'enseignements';

/**
 * One class or one group: its pupils, and what they are taught.
 */
@Component({
  selector: 'gadia-class-sheet',
  imports: [
    AeActions,
    AeBanner,
    AeBreadcrumbs,
    AeButton,
    AeCell,
    AeDataTable,
    AeEmptyState,
    AeIcon,
    AeSkeletonRows,
    AeTabPanel,
    AeTabs,
    NgTemplateOutlet,
    PageLayout,
    RouterLink,
    YearStrip,
  ],
  templateUrl: './class-sheet.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClassSheet {
  private readonly api = inject(ApiClient);
  private readonly abilities = inject(Abilities);
  private readonly router = inject(Router);
  private readonly years = inject(SchoolYears);
  protected readonly page = inject(BrowserPage);

  readonly id = input.required<string>();
  readonly tab = input<string | undefined>(undefined, { alias: 'onglet' });

  protected readonly isWide = isWideScreen();
  protected readonly counted = counted;
  protected readonly formatHours = formatHours;
  protected readonly formatShortDay = formatShortDay;
  protected readonly listedName = listedName;
  protected readonly yearName = yearName;

  /** Null until the first answer */
  protected readonly sheet = signal<Sheet | null>(null);
  protected readonly problem = signal('');

  protected readonly canOpenPeople = computed(() =>
    this.abilities.can('family_account.manage'),
  );
  protected readonly path = computed(() => [
    { label: 'Classes et groupes', link: '/classes' },
    { label: this.sheet()?.name ?? 'Fiche' },
  ]);
  protected readonly shownTab = computed(() =>
    this.tab() === COURSES_TAB ? COURSES_TAB : 'eleves',
  );
  protected readonly tabs = computed(() => [
    { value: 'eleves', label: 'Élèves', count: this.sheet()?.pupils.length },
    {
      value: COURSES_TAB,
      label: 'Enseignements',
      count: this.sheet()?.courses.length,
    },
  ]);
  protected readonly pupilColumns = computed<TableColumn[]>(() => [
    { key: 'name', label: 'Élève', width: '45%' },
    {
      key: 'others',
      label:
        this.sheet()?.kind === 'group' ? 'Classe d’origine' : 'Groupes suivis',
      width: '30%',
    },
    { key: 'dates', label: 'Arrivée ou départ en cours d’année' },
  ]);
  protected readonly courseColumns: TableColumn[] = [
    { key: 'subject', label: 'Matière', width: '26%' },
    { key: 'hours', label: 'Durée', numeric: true, width: '12%' },
    { key: 'teachers', label: 'Professeurs', width: '38%' },
    { key: 'groups', label: 'Élèves concernés' },
  ];

  protected readonly summary = computed(() => {
    const sheet = this.sheet();
    if (!sheet) return '';
    const pupils = counted(sheet.pupils.length, 'élève');
    const heads = sheet.headTeachers.map(nameOf);
    const parts = [sheet.level?.name, `${pupils}${this.describeOrigin(sheet)}`];
    if (sheet.kind === 'class')
      parts.push(
        heads.length > 1
          ? `professeurs principaux : ${listed(heads)}`
          : `professeur principal : ${heads[0] ?? 'à choisir'}`,
      );
    return parts.filter(Boolean).join(', ');
  });

  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      this.id();
      untracked(() => {
        this.sheet.set(null);
        this.load();
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.years.view(null);
    });
  }

  protected load() {
    this.pending.unsubscribe();
    this.problem.set('');
    this.pending = this.api
      .call('groups.show', { params: { id: this.id() } })
      .subscribe({
        next: (sheet) => {
          this.years.view(sheet.year.id);
          this.sheet.set(sheet);
        },
        error: (failure: ApiFailure) =>
          this.problem.set(describeFailure(failure)),
      });
  }

  protected open(tab: string | undefined) {
    this.router.navigate([], {
      queryParams: { onglet: tab === COURSES_TAB ? tab : null },
      queryParamsHandling: 'merge',
    });
  }

  private describeOrigin({ kind, pupils }: Sheet) {
    const classes = new Set(
      pupils.flatMap(({ others }) =>
        others.filter((one) => one.kind === 'class').map(({ id }) => id),
      ),
    ).size;
    if (kind === 'class' || !classes) return '';
    const from = classes > 1 ? `de ${classes} classes` : 'd’une classe';
    return ` ${pupils.length > 1 ? 'venus' : 'venu'} ${from}`;
  }

  /** The class of a pupil of a group, or the groups of a pupil of a class */
  protected describeOthers({ others }: Pupil) {
    const wanted = this.sheet()?.kind === 'group' ? 'class' : 'group';
    const names = others.filter(({ kind }) => kind === wanted);
    return names.length
      ? listed(names.map(({ name }) => name))
      : wanted === 'class'
        ? 'Aucune classe'
        : 'Aucun groupe';
  }

  protected describeDates({ arrivedOn, leavesOn }: Pupil) {
    return [
      arrivedOn && `arrivée le ${formatShortDay(arrivedOn)}`,
      leavesOn && `départ après le ${formatShortDay(leavesOn)}`,
    ]
      .filter(Boolean)
      .join(', ');
  }

  protected describePupil(pupil: Pupil) {
    return [this.describeOthers(pupil), this.describeDates(pupil)]
      .filter(Boolean)
      .join(', ');
  }

  protected teachersOf(course: Course) {
    const year = this.years.find(this.sheet()!.year.id);
    if (!year) return { whole: '', others: [], isMissing: false };
    return {
      ...describeTeachers(course, year),
      isMissing: hasNoTeacher(course, year),
    };
  }

  protected describeGroups({ groups }: Course) {
    if (groups.length > 1) return listed(groups.map(({ name }) => name));
    return this.sheet()?.kind === 'group' ? 'Groupe entier' : 'Classe entière';
  }
}
