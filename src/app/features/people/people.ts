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
  AeBadge,
  AeBanner,
  AeBulkActionBar,
  AeButton,
  AeCell,
  AeCheckbox,
  AeDataTable,
  AeEmptyState,
  AeFooter,
  AeInput,
  AeModal,
  AePagination,
  AeSearchField,
  AeSkeletonRows,
  TableColumn,
} from '@gadia/aether-ui';
import { EMPTY, expand, map, reduce, Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { CodeSheets } from '@core/code-sheets';
import { describeFailure } from '@core/error-messages';
import { SchoolYears, yearName } from '@core/school-years';
import { PageLayout } from '@shared/page-layout';
import { ACCOUNT_STATES, listedName, stateOf } from '@shared/person-name';
import { isWideScreen } from '@shared/wide-screen';

import { AddPerson, kindsToAdd } from './add-person';
import { NameKept } from './name-kept';
import {
  describeFunction,
  describeLinks,
  describeType,
  ListedPerson,
} from './person-texts';

const PER_PAGE = 50;
const TYPING_MS = 250;
const SHORTEST_SEARCH = 2;

const KINDS = {
  pupil: 'Élèves',
  guardian: 'Responsables',
  staff: 'Personnel',
} as const;

type Kind = keyof typeof KINDS;
type State = keyof typeof ACCOUNT_STATES;
type Filter = 'classe' | 'type' | 'etat' | 'rentree' | 'page';

const known = <Key extends string>(
  value: string | undefined,
  names: Record<Key, unknown>,
) => (value && Object.hasOwn(names, value) ? (value as Key) : null);

/**
 * Finds people and prepares their codes. The filters are in the address, so that a page can be
 * opened again, except the name.
 */
@Component({
  selector: 'gadia-people',
  imports: [
    AddPerson,
    AeActions,
    AeBadge,
    AeBanner,
    AeBulkActionBar,
    AeButton,
    AeCell,
    AeCheckbox,
    AeDataTable,
    AeEmptyState,
    AeFooter,
    AeInput,
    AeModal,
    AePagination,
    AeSearchField,
    AeSkeletonRows,
    PageLayout,
    RouterLink,
  ],
  templateUrl: './people.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class People {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly codes = inject(CodeSheets);
  protected readonly search = inject(NameKept).text;

  readonly groupId = input<string | undefined>(undefined, { alias: 'classe' });
  readonly kind = input<string | undefined>(undefined, { alias: 'type' });
  readonly state = input<string | undefined>(undefined, { alias: 'etat' });
  readonly page = input<string | undefined>();

  /** Shows those who need a code before the first day of this year */
  readonly comingYearId = input<string | undefined>(undefined, {
    alias: 'rentree',
  });
  private readonly years = inject(SchoolYears);
  protected readonly comingYear = computed(() => {
    const id = this.comingYearId();
    const year = this.years.all()?.find((one) => one.id === id);
    return year ? yearName(year) : '';
  });

  protected readonly canAdd = kindsToAdd(inject(Abilities)).length > 0;
  protected readonly adding = signal(false);
  protected readonly isWide = isWideScreen();
  protected readonly kinds = Object.entries(KINDS);
  protected readonly states = Object.entries(ACCOUNT_STATES);
  protected readonly columns: TableColumn[] = [
    { key: 'name', label: 'Nom' },
    { key: 'type', label: 'Type' },
    { key: 'function', label: 'Classe ou fonction' },
    { key: 'account', label: 'Compte' },
    { key: 'links', label: 'Liens' },
  ];
  protected readonly listedName = listedName;
  protected readonly stateOf = stateOf;
  protected readonly describeType = describeType;
  protected readonly describeFunction = describeFunction;
  protected readonly describeLinks = describeLinks;

  protected readonly groups = signal<Response<'groups.index'>>([]);

  /** Null without an answer to the current filters: the former people must not be chosen */
  protected readonly found = signal<Response<'people.index'> | null>(null);
  protected readonly loading = signal(false);
  protected readonly problem = signal('');

  /** Kept from one page of the list to another */
  protected readonly chosen = signal<ReadonlyMap<string, ListedPerson>>(
    new Map(),
  );
  protected readonly chosenIds = computed(() => [...this.chosen().keys()]);
  protected readonly gathering = signal(false);
  protected readonly confirming = signal(false);

  private readonly filters = computed(() => {
    const search = this.search().trim();
    return {
      search: search.length < SHORTEST_SEARCH ? null : search,
      groupId: this.groupId() || null,
      toActivateFor: this.comingYearId() || null,
      kind: known<Kind>(this.kind(), KINDS),
      status: known<State>(this.state(), ACCOUNT_STATES),
    };
  });
  protected readonly pageNumber = computed(() =>
    Math.max(1, Math.trunc(Number(this.page())) || 1),
  );
  protected readonly pages = computed(() =>
    Math.max(1, Math.ceil((this.found()?.total ?? 0) / PER_PAGE)),
  );
  protected readonly isFiltered = computed(() =>
    Object.values(this.filters()).some(Boolean),
  );
  protected readonly counts = computed(() => {
    const statuses = [...this.chosen().values()].map(
      ({ account }) => account?.status ?? 'none',
    );
    const count = (status: string) =>
      statuses.filter((one) => one === status).length;
    return {
      total: statuses.length,
      active: count('active'),
      pending: count('pending'),
      disabled: count('disabled'),
    };
  });

  private pending = Subscription.EMPTY;
  private gathered = Subscription.EMPTY;
  private typing?: ReturnType<typeof setTimeout>;

  constructor() {
    this.api.call('groups.index').subscribe({
      next: (groups) => this.groups.set(groups),
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
    effect(() => {
      this.filters();
      this.pageNumber();
      untracked(() => this.load());
    });
    effect(() => {
      this.filters();
      untracked(() => {
        this.gathered.unsubscribe();
        this.gathering.set(false);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.pending.unsubscribe();
      this.gathered.unsubscribe();
      clearTimeout(this.typing);
    });
  }

  /** A new question replaces the one in progress: a slow answer cannot come after it */
  protected load() {
    this.pending.unsubscribe();
    this.loading.set(true);
    this.pending = this.ask(this.pageNumber()).subscribe({
      next: (found) => {
        this.loading.set(false);
        this.problem.set('');
        this.found.set(found);
      },
      error: (failure: ApiFailure) => {
        this.loading.set(false);
        this.found.set(null);
        this.problem.set(describeFailure(failure));
      },
    });
  }

  private ask(page: number) {
    return this.api.call('people.index', {
      query: { ...this.filters(), page },
    });
  }

  protected type(text: string | null) {
    clearTimeout(this.typing);
    this.typing = setTimeout(() => {
      this.search.set(text ?? '');
      this.filter('page', null);
    }, TYPING_MS);
  }

  protected filter(name: Filter, value: string | number | null) {
    const queryParams = {
      ...(name === 'page' ? {} : { page: null }),
      [name]: value || null,
    };
    this.router.navigate([], {
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  protected endAdding() {
    this.adding.set(false);
    this.load();
  }

  /** On a phone, the same details on one line */
  protected summarise(person: ListedPerson) {
    return [describeType, describeFunction, describeLinks]
      .map((describe) => describe(person))
      .filter(Boolean)
      .join(' – ');
  }

  protected choose(ids: string[]) {
    const here = new Map(this.found()?.people.map((one) => [one.id, one]));
    const chosen = ids.map((id) => this.chosen().get(id) ?? here.get(id)!);
    this.keep(chosen);
  }

  protected toggle(person: ListedPerson, isChosen: boolean) {
    const others = this.chosenIds().filter((id) => id !== person.id);
    this.choose(isChosen ? [...others, person.id] : others);
  }

  /** Reads every page of the list, one after the other */
  protected chooseAll() {
    this.gathering.set(true);
    let page = 1;
    this.gathered = this.ask(page)
      .pipe(
        expand(({ total }) =>
          page * PER_PAGE < total ? this.ask(++page) : EMPTY,
        ),
        map(({ people }) => people),
        reduce((all, people) => [...all, ...people], [] as ListedPerson[]),
      )
      .subscribe({
        next: (people) => {
          this.gathering.set(false);
          this.keep([...this.chosen().values(), ...people]);
        },
        error: (failure: ApiFailure) => {
          this.gathering.set(false);
          this.problem.set(describeFailure(failure));
        },
      });
  }

  protected keepNeverActivated() {
    this.keep(
      [...this.chosen().values()].filter(
        ({ account }) => !account || account.status === 'pending',
      ),
    );
    if (!this.chosen().size) this.confirming.set(false);
  }

  protected clear() {
    this.keep([]);
  }

  protected createCodes() {
    this.confirming.set(false);
    this.codes.prepare(
      [...this.chosen().values()],
      this.comingYearId() || null,
    );
    this.router.navigateByUrl('/personnes/codes');
  }

  private keep(people: ListedPerson[]) {
    this.chosen.set(new Map(people.map((one) => [one.id, one])));
  }
}
