import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeField,
  AeFooter,
  AeInput,
  AeModal,
} from '@gadia/aether-ui';

import { ApiClient } from '@core/api-client';
import { injectChange } from '@shared/change';
import { counted } from '@shared/texts';

import {
  findTwin,
  nameSeries,
  nameTypes,
  readCapacity,
  RoomPlan,
} from './room-list';
import { TypeChoice } from './type-choice';

const MOST_NAMES = 5;

/**
 * Creates the rooms whose names follow each other, all at once.
 */
@Component({
  selector: 'gadia-room-series',
  imports: [
    AeBanner,
    AeButton,
    AeField,
    AeFooter,
    AeInput,
    AeModal,
    TypeChoice,
  ],
  template: `
    <ae-modal
      heading="Ajouter une série de salles"
      width="620px"
      [open]="true"
      (openChange)="$event || closed.emit()"
    >
      <form
        id="series"
        class="flex flex-col gap-4"
        novalidate
        (submit)="$event.preventDefault(); create()"
      >
        @if (change.problem()) {
          <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
        }
        <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
          <ae-field label="De">
            <input
              #fromField
              aeInput
              maxlength="50"
              autocomplete="off"
              placeholder="B201"
              [value]="from()"
              (input)="from.set(fromField.value)"
            />
          </ae-field>
          <ae-field label="À">
            <input
              #untilField
              aeInput
              maxlength="50"
              autocomplete="off"
              placeholder="B210"
              [value]="until()"
              (input)="until.set(untilField.value)"
            />
          </ae-field>
          <ae-field label="Places, facultatif" class="col-span-2 md:col-span-1">
            <input
              #capacityField
              aeInput
              inputmode="numeric"
              maxlength="4"
              autocomplete="off"
              [value]="capacity()"
              (input)="capacity.set(capacityField.value)"
            />
          </ae-field>
        </div>
        @if (plan().sites.length > 1) {
          <ae-field label="Site">
            <select #siteField aeInput (change)="siteId.set(siteField.value)">
              @for (site of plan().sites; track site.id) {
                <option [value]="site.id" [selected]="site.id === siteId()">
                  {{ site.name }}
                </option>
              }
            </select>
          </ae-field>
        }
        <gadia-type-choice [types]="plan().types" [(chosen)]="typeIds" />
        @if (isFilled() && series().problem) {
          <ae-banner tone="danger">{{ series().problem }}</ae-banner>
        }
        @if (taken().length && free().length) {
          <ae-banner tone="warning" [heading]="takenNames()">
            {{
              taken().length > 1
                ? 'Gadia ne les changera pas et créera seulement les autres.'
                : 'Gadia ne la changera pas et créera seulement les autres.'
            }}
          </ae-banner>
        }
        @if (series().names.length) {
          <section class="gadia-headcount" aria-label="Aperçu de la série">
            <div role="status">
              <p class="ae-ui ae-strong">
                Aperçu : {{ counted(series().names.length, 'salle') }}
              </p>
              <p class="ae-small ae-muted">{{ summary() }}</p>
            </div>
            <ul class="gadia-room-names" tabindex="0" aria-label="Noms">
              @for (name of series().names; track name) {
                <li [class.is-taken]="taken().includes(name)">
                  {{ name }}
                  @if (taken().includes(name)) {
                    <span class="ae-caption">existe déjà</span>
                  }
                </li>
              }
            </ul>
          </section>
        }
      </form>
      <ng-container aeFooter>
        @if (series().names.length && !free().length) {
          <p class="ae-small ae-muted flex-1">
            Toutes ces salles existent déjà.
          </p>
        }
        <button aeButton (click)="closed.emit()">Annuler</button>
        <button
          aeButton
          variant="primary"
          type="submit"
          form="series"
          [disabled]="!free().length"
          [loading]="change.sending()"
        >
          {{ label() }}
        </button>
      </ng-container>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomSeries {
  private readonly api = inject(ApiClient);
  protected readonly change = injectChange();
  protected readonly counted = counted;

  readonly plan = input.required<RoomPlan>();

  /** Gives what to tell the person */
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly from = signal('');
  protected readonly until = signal('');
  protected readonly capacity = signal('');
  protected readonly typeIds = signal<string[]>([]);
  protected readonly siteId = linkedSignal(
    () => this.plan().sites.at(0)?.id ?? '',
  );

  protected readonly isFilled = computed(
    () => !!this.from().trim() && !!this.until().trim(),
  );
  protected readonly series = computed(() =>
    nameSeries(this.from(), this.until()),
  );
  protected readonly taken = computed(() => {
    const [{ rooms }, siteId] = [this.plan(), this.siteId()];
    return this.series().names.filter((name) =>
      findTwin(rooms, { name, siteId }),
    );
  });
  protected readonly free = computed(() =>
    this.series().names.filter((name) => !this.taken().includes(name)),
  );
  protected readonly takenNames = computed(() => {
    const names = this.taken();
    const others = names.length - MOST_NAMES;
    const shown = names.slice(0, MOST_NAMES).join(', ');
    if (others > 0)
      return `${shown} et ${counted(others, 'autre')} existent déjà.`;
    return `${shown} ${names.length > 1 ? 'existent' : 'existe'} déjà.`;
  });
  protected readonly summary = computed(() => {
    const { types, sites } = this.plan();
    const capacity = readCapacity(this.capacity());
    const site = sites.find(({ id }) => id === this.siteId());
    const parts = [
      capacity === null
        ? 'Capacité à remplir plus tard'
        : counted(capacity, 'place'),
      nameTypes(types, this.typeIds()),
      sites.length > 1 && site ? site.name : '',
    ];
    return parts.filter(Boolean).join(', ');
  });
  protected readonly label = computed(() => {
    const count = this.free().length;
    if (!count) return 'Créer les salles';
    if (!this.taken().length) return `Créer ${counted(count, 'salle')}`;
    return count > 1
      ? `Créer les ${count} autres salles`
      : 'Créer l’autre salle';
  });

  protected create() {
    const names = this.free();
    if (!names.length) return;
    this.change.send(
      this.api.call('rooms.create', {
        body: {
          names,
          siteId: this.siteId() || null,
          typeIds: this.typeIds(),
          capacity: readCapacity(this.capacity()),
        },
      }),
      () =>
        this.saved.emit(
          `${counted(names.length, 'salle créée', 'salles créées')}.`,
        ),
    );
  }
}
