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
  AeBadge,
  AeBanner,
  AeButton,
  AeCell,
  AeDataTable,
  AeEmptyState,
  AeInput,
  AeModal,
  AeSkeletonRows,
  AeTabPanel,
  AeTabs,
  Tab,
  TableColumn,
} from '@gadia/aether-ui';
import { map, Observable, Subscription } from 'rxjs';

import { Abilities, Action } from '@core/abilities';
import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { EVENT_NAMES } from '@features/account/activity';
import { describeDevice } from '@features/account/device-name';
import { ACTION_NAMES } from '@shared/actions';
import { formatMoment } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { FoundName, NameSearch } from '@shared/name-search';
import { PageLayout } from '@shared/page-layout';
import { loggedName, nameOf } from '@shared/person-name';
import { isWideScreen } from '@shared/wide-screen';

import {
  Access,
  describeAccess,
  describeEvent,
  Kind,
  SecurityEvent,
} from './log-sentences';

type LogName = 'securite' | 'consultations';
type Filter = 'onglet' | 'personne' | 'du' | 'au' | 'evenement' | 'droit';
type Nature = 'refused' | 'change' | 'reading';

interface Line {
  id: string;
  moment: string;
  sentence: string;
  device: string;
  nature: Nature | null;

  /** Those it is about, to name the person chosen in the address */
  people: SecurityEvent['person'][];
}

interface Part {
  lines: Line[];
  next: string | null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayOf = (text: string | undefined) =>
  text && DAY.test(text) ? text : null;

const lineOfEvent = (event: SecurityEvent): Line => ({
  id: event.id,
  moment: formatMoment(event.createdAt),
  sentence: describeEvent(event),
  device: [event.userAgent && describeDevice(event.userAgent), event.address]
    .filter(Boolean)
    .join(', '),
  nature: null,
  people: [event.person, event.actor],
});

const describeNature = ({ isRefused, isChange }: Access): Nature => {
  if (isRefused) return 'refused';
  return isChange ? 'change' : 'reading';
};

const lineOfAccess = (access: Access): Line => ({
  id: access.id,
  moment: formatMoment(access.createdAt),
  sentence: describeAccess(access),
  device: '',
  nature: describeNature(access),
  people: [access.person, access.targetPerson],
});

/**
 * Reads the two logs. The filters are in the address, so that a page can be opened again.
 */
@Component({
  selector: 'gadia-logs',
  imports: [
    AeActions,
    AeBadge,
    AeBanner,
    AeButton,
    AeCell,
    AeDataTable,
    AeEmptyState,
    AeInput,
    AeModal,
    AeSkeletonRows,
    AeTabPanel,
    AeTabs,
    NameSearch,
    PageLayout,
  ],
  templateUrl: './logs.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logs {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  private readonly router = inject(Router);

  readonly log = input<string | undefined>(undefined, { alias: 'onglet' });
  readonly personId = input<string | undefined>(undefined, {
    alias: 'personne',
  });
  readonly from = input<string | undefined>(undefined, { alias: 'du' });
  readonly until = input<string | undefined>(undefined, { alias: 'au' });
  readonly kind = input<string | undefined>(undefined, { alias: 'evenement' });
  readonly action = input<string | undefined>(undefined, { alias: 'droit' });

  protected readonly abilities = inject(Abilities);
  protected readonly isWide = isWideScreen();
  protected readonly tabs: Tab[] = [
    { value: 'securite', label: 'Sécurité' },
    { value: 'consultations', label: 'Consultations' },
  ];
  protected readonly natures = {
    refused: { label: 'Refus', tone: 'danger' },
    change: { label: 'Modification', tone: 'warning' },
    reading: { label: 'Consultation', tone: 'neutral' },
  } as const;
  protected readonly kinds = Object.entries(EVENT_NAMES);
  protected readonly actions = Object.entries(ACTION_NAMES);

  protected readonly open = computed<LogName>(() =>
    this.log() === 'consultations' ? 'consultations' : 'securite',
  );
  protected readonly columns = computed<TableColumn[]>(() => [
    { key: 'moment', label: 'Date', width: '13rem' },
    { key: 'sentence', label: 'Ce qui s’est passé' },
    this.open() === 'securite'
      ? { key: 'device', label: 'Appareil' }
      : { key: 'nature', label: 'Type' },
  ]);
  private readonly filters = computed(() => {
    const [kind, action] = [this.kind() ?? '', this.action() ?? ''];
    return {
      log: this.open(),
      personId: this.personId() || null,
      from: dayOf(this.from()),
      until: dayOf(this.until()),
      kind: Object.hasOwn(EVENT_NAMES, kind) ? (kind as Kind) : null,
      action: Object.hasOwn(ACTION_NAMES, action) ? (action as Action) : null,
    };
  });

  private readonly read = signal<(Part & { log: LogName }) | null>(null);

  /** Null until the first answer about the open log */
  protected readonly shown = computed(() => {
    const read = this.read();
    return read?.log === this.open() ? read : null;
  });
  protected readonly loading = signal(false);
  protected readonly problem = signal('');
  protected readonly choosing = signal(false);
  private readonly chosen = signal<FoundName | null>(null);

  /** Name behind the identifier of the address, when something tells it */
  protected readonly personName = computed(() => {
    const id = this.personId();
    const chosen = this.chosen();
    if (chosen?.id === id && chosen) return nameOf(chosen);
    const people = this.shown()?.lines.flatMap((line) => line.people);
    const found = people?.find((person) => person?.id === id);
    return found ? loggedName(found) : 'Une personne';
  });

  /** Last line before the part being read, null for the beginning */
  protected part: string | null = null;
  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      this.filters();
      untracked(() => this.load(null));
    });
    inject(DestroyRef).onDestroy(() => this.pending.unsubscribe());
  }

  protected readonly findPeople = (search: string) =>
    this.api
      .call('people.index', { query: { search } })
      .pipe(map(({ people }) => people));

  protected choose(person: FoundName) {
    this.chosen.set(person);
    this.choosing.set(false);
    this.filter({ personne: person.id });
  }

  protected openLog(log: string | undefined) {
    this.filter({ onglet: log ?? null, evenement: null, droit: null });
  }

  protected filter(change: Partial<Record<Filter, string | null>>) {
    const entries = Object.entries(change);
    this.router.navigate([], {
      queryParams: Object.fromEntries(
        entries.map(([name, value]) => [name, value || null]),
      ),
      queryParamsHandling: 'merge',
    });
  }

  protected natureOf({ nature }: Line) {
    return nature && this.natures[nature];
  }

  /** Two quick taps only ask once */
  protected readMore(part: string | null) {
    if (!this.loading()) this.load(part);
  }

  /** New filters replace the question in progress: a slow answer cannot come after them */
  private load(part: string | null) {
    const { log } = this.filters();
    this.pending.unsubscribe();
    this.part = part;
    this.loading.set(true);
    this.pending = this.ask(part).subscribe({
      next: ({ lines, next }) => {
        const known = part ? (this.shown()?.lines ?? []) : [];
        this.loading.set(false);
        this.problem.set('');
        this.read.set({ log, lines: [...known, ...lines], next });
        if (part)
          this.focus(
            `:is(tbody tr, [data-lines] > li):nth-child(${known.length + 1})`,
          );
      },
      error: (failure: ApiFailure) => {
        this.loading.set(false);
        this.problem.set(describeFailure(failure));
      },
    });
  }

  private ask(before: string | null): Observable<Part> {
    const { log, kind, action, ...common } = this.filters();
    if (log === 'securite')
      return this.api
        .call('logs.security', { query: { ...common, kind, before } })
        .pipe(
          map(({ events, next }) => ({ lines: events.map(lineOfEvent), next })),
        );
    return this.api
      .call('logs.accesses', { query: { ...common, action, before } })
      .pipe(
        map(({ accesses, next }) => ({
          lines: accesses.map(lineOfAccess),
          next,
        })),
      );
  }
}
