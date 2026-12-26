import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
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
import { forkJoin, Subscription } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { PageLayout } from '@shared/page-layout';
import { counted, plain } from '@shared/texts';
import { isWideScreen } from '@shared/wide-screen';

import { nameTypes, Room, RoomPlan } from './room-list';
import { RoomPanel } from './room-panel';
import { RoomSeries } from './room-series';
import { RoomSettings } from './room-settings';

const COLUMNS: TableColumn[] = [
  { key: 'name', label: 'Nom', width: '18%' },
  { key: 'types', label: 'Types', width: '28%' },
  { key: 'capacity', label: 'Capacité', width: '27%' },
  { key: 'state', label: 'État', width: '15%' },
];

/**
 * The rooms of the school, site by site.
 */
@Component({
  selector: 'gadia-rooms',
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
    NgTemplateOutlet,
    PageLayout,
    RoomPanel,
    RoomSeries,
    RoomSettings,
  ],
  templateUrl: './rooms.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Rooms {
  private readonly api = inject(ApiClient);
  private readonly toaster = inject(AeToaster);
  private readonly abilities = inject(Abilities);
  protected readonly isWide = isWideScreen();
  protected readonly counted = counted;
  protected readonly nameTypes = nameTypes;

  protected readonly canManage = computed(() =>
    this.abilities.can('structure.manage'),
  );
  protected readonly columns = computed(() =>
    this.canManage()
      ? [...COLUMNS, { key: 'action', label: 'Action', width: '12%' }]
      : COLUMNS,
  );

  /** Null until the first answer */
  protected readonly plan = signal<RoomPlan | null>(null);
  protected readonly problem = signal('');

  protected readonly search = signal('');
  protected readonly siteId = signal('');
  protected readonly typeId = signal('');
  protected readonly groups = computed(() => {
    const { rooms, sites } = this.plan() ?? { rooms: [], sites: [] };
    const [text, siteId, typeId] = [
      plain(this.search().trim()),
      this.siteId(),
      this.typeId(),
    ];
    const found = rooms.filter(
      (room) =>
        plain(room.name).includes(text) &&
        (!siteId || room.siteId === siteId) &&
        (!typeId || room.typeIds.includes(typeId)),
    );
    return sites
      .map(({ id, name }) => ({
        id,
        name,
        rooms: found.filter((room) => room.siteId === id),
      }))
      .filter((site) => site.rooms.length);
  });

  protected readonly summary = computed(() => {
    const rooms = this.plan()?.rooms;
    if (!rooms) return '';
    if (!rooms.length) return 'Aucune salle';
    const active = rooms.filter(({ isActive }) => isActive).length;
    const closed = rooms.length - active;
    return `${counted(active, 'salle')} en service${closed ? `, ${closed} hors service` : ''}`;
  });

  /** What is open above the page */
  protected readonly task = signal<'room' | 'series' | 'settings' | null>(null);

  /** The room that is being corrected, or null for a new one */
  protected readonly room = signal<Room | null>(null);

  private pending = Subscription.EMPTY;

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => this.pending.unsubscribe());
  }

  protected load() {
    this.pending.unsubscribe();
    this.problem.set('');
    this.pending = forkJoin({
      rooms: this.api.call('rooms.index'),
      sites: this.api.call('sites.index'),
      types: this.api.call('room_types.index'),
    }).subscribe({
      next: (plan) => this.plan.set(plan),
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected describe({ typeIds, capacity }: Room) {
    const types = nameTypes(this.plan()?.types ?? [], typeIds);
    return [types, capacity ? counted(capacity, 'place') : '']
      .filter(Boolean)
      .join(', ');
  }

  protected open(task: 'room' | 'series' | 'settings') {
    this.room.set(null);
    this.task.set(task);
  }

  protected change(room: Room) {
    this.room.set(room);
    this.task.set('room');
  }

  protected finish(text: string) {
    this.task.set(null);
    this.toaster.show(text, { tone: 'success' });
    this.load();
  }

  protected showAll() {
    this.search.set('');
    this.siteId.set('');
    this.typeId.set('');
  }
}
