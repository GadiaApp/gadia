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
  AeBulkActionBar,
  AeButton,
  AeCell,
  AeCheckbox,
  AeDataTable,
  AeEmptyState,
  AeModal,
  AeSkeletonRows,
  AeTabPanel,
  AeTabs,
  AeToaster,
  TableColumn,
} from '@gadia/aether-ui';
import { Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { BrowserPage } from '@core/browser-page';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { SchoolYears, yearName } from '@core/school-years';
import { CourseAction } from '@shared/course-action';
import { CourseTeachers } from '@shared/course-teachers';
import { Course } from '@shared/course-texts';
import { formatShortDay } from '@shared/dates';
import { PageLayout } from '@shared/page-layout';
import { listedName, nameOf } from '@shared/person-name';
import { counted, formatHours, listed } from '@shared/texts';
import { isWideScreen } from '@shared/wide-screen';
import { YearStrip } from '@shared/year-strip';

import { ChangeClass } from '../class-forms/change-class';
import { EnrolPupils } from '../class-forms/enrol-pupils';
import { Done } from '../class-forms/enrolment-texts';
import { GroupForm } from '../class-forms/group-form';
import { JoinGroup } from '../class-forms/join-group';
import { LeaveGroup } from '../class-forms/leave-group';
import { LeaveSchool } from '../class-forms/leave-school';
import { CoursePanel } from '../course-panel/course-panel';

type Sheet = Response<'groups.show'>;
type Pupil = Sheet['pupils'][number];

const COURSES_TAB = 'enseignements';

interface ClassChange {
  fromId: string;
  toId: string;
  pupilIds: string[];
  on: string;
}

/** What a window of the page is open for */
type Task =
  | 'change'
  | 'join'
  | 'leave'
  | 'depart'
  | 'enrol'
  | 'edit'
  | 'delete';

/**
 * One class or one group: its pupils, and what they are taught.
 */
@Component({
  selector: 'gadia-class-sheet',
  imports: [
    AeActions,
    AeBanner,
    AeBreadcrumbs,
    AeBulkActionBar,
    AeButton,
    AeCell,
    AeCheckbox,
    AeDataTable,
    AeEmptyState,
    AeModal,
    AeSkeletonRows,
    AeTabPanel,
    AeTabs,
    ChangeClass,
    CourseAction,
    CoursePanel,
    CourseTeachers,
    EnrolPupils,
    GroupForm,
    JoinGroup,
    LeaveGroup,
    LeaveSchool,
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
  private readonly toaster = inject(AeToaster);
  private readonly proof = inject(Proof);
  private readonly destroyRef = inject(DestroyRef);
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
  /** With its dates. Null while it is over: nothing changes any more. */
  protected readonly openYear = computed(() => {
    const sheet = this.sheet();
    const year = sheet && this.years.find(sheet.year.id);
    return year && year.state !== 'over' ? year : null;
  });
  protected readonly canEnrol = computed(
    () => !!this.openYear() && this.abilities.can('pupil.enrol'),
  );
  protected readonly canManage = computed(
    () => !!this.openYear() && this.abilities.can('class.manage'),
  );
  protected readonly isEmpty = computed(() => {
    const sheet = this.sheet();
    return !sheet?.pupils.length && !sheet?.courses.length;
  });
  protected readonly selected = signal<string[]>([]);
  protected readonly chosen = computed(
    () =>
      this.sheet()?.pupils.filter(({ id }) => this.selected().includes(id)) ??
      [],
  );
  protected readonly task = signal<Task | null>(null);
  protected readonly editing = signal<{ course: Course | null } | null>(null);

  /** The dates of the year that is shown, over or not */
  protected readonly year = computed(() => {
    const sheet = this.sheet();
    return sheet && this.years.find(sheet.year.id);
  });
  protected readonly deleting = signal(false);
  protected readonly deletionProblem = signal('');

  /** Title of the shared window. The class and the departure have their own. */
  protected readonly heading = computed(() => {
    const name = this.sheet()?.name ?? '';
    const headings: Record<Task, string> = {
      change: 'Changer de classe',
      join: 'Ajouter à un groupe',
      leave: 'Retirer du groupe',
      enrol: `Inscrire des élèves en ${name}`,
      edit: '',
      depart: '',
      delete: `Supprimer ${name}`,
    };
    const task = this.task();
    return task ? headings[task] : '';
  });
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
  protected readonly courseColumns = computed<TableColumn[]>(() => [
    { key: 'subject', label: 'Matière', width: '26%' },
    { key: 'hours', label: 'Durée', numeric: true, width: '10%' },
    { key: 'teachers', label: 'Professeurs', width: '34%' },
    { key: 'groups', label: 'Élèves concernés' },
    ...(this.canManage() ? [{ key: 'action', label: 'Action' }] : []),
  ]);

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
        this.selected.set([]);
        this.task.set(null);
        this.editing.set(null);
        this.load();
      });
    });
    this.destroyRef.onDestroy(() => {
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

  protected toggle(id: string, isChosen: boolean) {
    const others = this.selected().filter((one) => one !== id);
    this.selected.set(isChosen ? [...others, id] : others);
  }

  protected start(task: Task) {
    this.deletionProblem.set('');
    this.task.set(task);
  }

  /** An undo can come after the page is left: there is nothing to read again then */
  protected finish(done?: Done) {
    if (done)
      this.toaster.show(done.text, {
        tone: 'success',
        action: done.undo && { label: 'Annuler', run: done.undo },
      });
    if (this.destroyRef.destroyed) return;
    this.task.set(null);
    this.editing.set(null);
    this.selected.set([]);
    this.load();
  }

  protected readonly finishDeparture = (done: Done) => this.finish(done);

  protected finishChange({
    done,
    toId,
    on,
  }: {
    done: Done;
    toId: string;
    on: string;
  }) {
    const body = {
      fromId: toId,
      toId: this.id(),
      pupilIds: this.chosen().map(({ id }) => id),
      on,
    };
    this.finish({ ...done, undo: () => this.undoChange(body) });
  }

  private undoChange(body: ClassChange) {
    this.proof
      .before(this.api.call('enrolments.change_class', { body }))
      .subscribe({
        next: () => this.finish({ text: 'Le changement est annulé.' }),
        error: (failure: ApiFailure) =>
          this.toaster.show(describeFailure(failure), { tone: 'danger' }),
      });
  }

  protected remove() {
    const params = { id: this.id() };
    this.deletionProblem.set('');
    this.deleting.set(true);
    this.proof.before(this.api.call('groups.remove', { params })).subscribe({
      next: () => {
        this.toaster.show(`${this.sheet()?.name} est supprimé.`, {
          tone: 'success',
        });
        this.router.navigateByUrl('/classes');
      },
      error: (failure: ApiFailure) => {
        this.deleting.set(false);
        this.deletionProblem.set(describeFailure(failure));
      },
      complete: () => this.deleting.set(false),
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

  protected describeGroups({ groups }: Course) {
    if (groups.length > 1) return listed(groups.map(({ name }) => name));
    return this.sheet()?.kind === 'group' ? 'Groupe entier' : 'Classe entière';
  }
}
