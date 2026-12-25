import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AeActions,
  AeBadge,
  AeBanner,
  AeButton,
  AeCell,
  AeDataTable,
  AeModal,
  AeSkeletonRows,
  AeToaster,
  TableColumn,
} from '@gadia/aether-ui';
import { forkJoin, of, Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Session } from '@core/session';
import { formatPeriod, today } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { PageLayout } from '@shared/page-layout';
import { ACCOUNT_STATES, listedName, nameOf } from '@shared/person-name';
import { ROLE_NAMES } from '@shared/roles';
import { isWideScreen } from '@shared/wide-screen';

import { RoleEnd } from './role-end';
import { RoleForm } from './role-form';
import { Level, StaffRole } from './staff-role';

/**
 * Who works at the school besides the teachers: present and future roles.
 */
@Component({
  selector: 'gadia-staff',
  imports: [
    AeActions,
    AeBadge,
    AeBanner,
    AeButton,
    AeCell,
    AeDataTable,
    AeModal,
    AeSkeletonRows,
    PageLayout,
    RoleEnd,
    RoleForm,
    RouterLink,
  ],
  templateUrl: './staff.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Staff {
  private readonly abilities = inject(Abilities);
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  private readonly toaster = inject(AeToaster);

  protected readonly isWide = isWideScreen();
  protected readonly columns: TableColumn[] = [
    { key: 'name', label: 'Nom' },
    { key: 'role', label: 'Rôle' },
    { key: 'levels', label: 'Élèves suivis' },
    { key: 'dates', label: 'Dates' },
    { key: 'account', label: 'Compte' },
    { key: 'end', label: 'Action' },
  ];
  protected readonly formatPeriod = formatPeriod;
  protected readonly listedName = listedName;
  protected readonly nameOf = nameOf;

  /** Null until the first answer */
  protected readonly roles = signal<StaffRole[] | null>(null);
  protected readonly levels = signal<Level[] | null>(null);
  protected readonly problem = signal('');
  protected readonly giving = signal(false);
  protected readonly ending = signal<StaffRole | null>(null);
  private readonly lastGiven = signal<string | null>(null);

  /** Who has just received a role, and cannot use it yet */
  protected readonly newcomer = computed(() =>
    this.roles()?.find(
      ({ id, person }) => id === this.lastGiven() && person.status !== 'active',
    ),
  );

  /** Same count as the API, which keeps one of them at least */
  protected readonly admins = computed(() => {
    const lasting = (this.roles() ?? []).filter(
      ({ role, startsOn, endsOn, person }) =>
        role === 'admin' &&
        startsOn <= today() &&
        !endsOn &&
        person.status === 'active',
    );
    return new Set(lasting.map(({ person }) => person.id)).size;
  });
  private pending = Subscription.EMPTY;

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => this.pending.unsubscribe());
  }

  /**
   * No role can be given before the levels are known: without any choice, it covers the whole
   * school.
   */
  protected load() {
    const known = this.levels();
    this.pending.unsubscribe();
    this.pending = forkJoin({
      levels: known ? of(known) : this.api.call('levels.index'),
      roles: this.api.call('staff.index'),
    }).subscribe({
      next: ({ levels, roles }) => {
        this.problem.set('');
        this.levels.set(levels);
        this.roles.set(roles);
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected given(id: string) {
    this.giving.set(false);
    this.lastGiven.set(id);
    this.follow('Rôle donné.');
  }

  protected ended() {
    this.ending.set(null);
    this.follow('Rôle terminé.');
  }

  /** The change can be about oneself: the session is read again before the list */
  private follow(message: string) {
    this.toaster.show(message, { tone: 'success' });
    this.focus('h1');
    this.session.refresh().subscribe({
      next: () => {
        if (this.abilities.can('staff.manage')) this.load();
        else this.router.navigateByUrl('/');
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected readonly rowName = ({ person }: StaffRole) => listedName(person);

  protected stateOf({ status }: { status: string | null }) {
    return ACCOUNT_STATES[(status ?? 'none') as keyof typeof ACCOUNT_STATES];
  }

  protected roleOf({ role }: StaffRole) {
    return ROLE_NAMES[role];
  }

  protected levelsOf({ levels }: StaffRole) {
    return levels.map(({ name }) => name).join(', ') || 'Tout l’établissement';
  }

  protected endLabel({ person, role }: StaffRole) {
    return `Terminer le rôle ${ROLE_NAMES[role]} de ${nameOf(person)}`;
  }
}
