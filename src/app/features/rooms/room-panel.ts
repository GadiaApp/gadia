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
  AeActions,
  AeBanner,
  AeButton,
  AeField,
  AeFooter,
  AeInput,
  AeModal,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { DeleteQuestion } from '@features/school-year/delete-question';
import { injectChange } from '@shared/change';
import { injectFocus } from '@shared/focus';

import { findTwin, readCapacity, Room, RoomPlan } from './room-list';
import { TypeChoice } from './type-choice';

/**
 * Creates a room, corrects it, takes it out of service or deletes it.
 */
@Component({
  selector: 'gadia-room-panel',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeField,
    AeFooter,
    AeInput,
    AeModal,
    DeleteQuestion,
    TypeChoice,
  ],
  template: `
    <ae-modal
      class="gadia-panel"
      [heading]="room()?.name ?? 'Créer une salle'"
      [open]="true"
      (openChange)="$event || closed.emit()"
    >
      <form
        id="room"
        class="flex flex-col gap-4"
        novalidate
        (submit)="$event.preventDefault(); save()"
      >
        @if (change.problem()) {
          <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
        }
        <ae-field label="Nom" [error]="twin()">
          <input
            #nameField
            aeInput
            maxlength="50"
            autocomplete="off"
            [value]="name()"
            (input)="name.set(nameField.value)"
          />
        </ae-field>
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
        <ae-field
          label="Capacité, facultative"
          [help]="
            capacity()
              ? 'En nombre de places.'
              : 'En nombre de places. À remplir pour le calcul de l’emploi du temps.'
          "
        >
          <input
            #capacityField
            aeInput
            class="max-w-[96px]"
            inputmode="numeric"
            maxlength="4"
            autocomplete="off"
            [value]="capacity()"
            (input)="capacity.set(capacityField.value)"
          />
        </ae-field>
      </form>
      @if (room(); as one) {
        <div class="mt-4 border-t border-border pt-4">
          @if (!one.isActive) {
            <ae-banner tone="neutral" heading="Cette salle est hors service.">
              Elle n’est plus proposée. Les cours passés la montrent toujours.
              <button
                aeActions
                aeButton
                size="sm"
                [loading]="change.sending()"
                (click)="setActive(one, true)"
              >
                Remettre en service
              </button>
            </ae-banner>
          } @else if (question() === 'close') {
            <div
              class="gadia-close-question"
              role="group"
              [attr.aria-label]="'Mettre « ' + one.name + ' » hors service ?'"
            >
              <p class="ae-ui ae-strong">
                Mettre « {{ one.name }} » hors service ?
              </p>
              <p class="ae-ui">
                Elle ne sera plus proposée pour un nouveau cours. Les cours déjà
                placés y restent : déplacez-les si besoin.
              </p>
              <div class="flex flex-wrap gap-2">
                <button aeButton size="sm" (click)="question.set(null)">
                  Garder en service
                </button>
                <button
                  aeButton
                  size="sm"
                  variant="primary"
                  [loading]="change.sending()"
                  (click)="setActive(one, false)"
                >
                  Mettre hors service
                </button>
              </div>
            </div>
          } @else if (question() === 'delete') {
            <gadia-delete-question
              [name]="one.name"
              detail="Vous ne pourrez pas revenir en arrière."
              [sending]="change.sending()"
              (kept)="question.set(null)"
              (confirmed)="remove(one)"
            />
          } @else {
            <div class="flex flex-wrap gap-2">
              <button aeButton size="sm" (click)="ask('close')">
                Mettre hors service
              </button>
              <button
                aeButton
                size="sm"
                variant="danger-quiet"
                (click)="ask('delete')"
              >
                Supprimer cette salle
              </button>
            </div>
          }
        </div>
      }
      <ng-container aeFooter>
        <button aeButton (click)="closed.emit()">Annuler</button>
        <button
          aeButton
          variant="primary"
          type="submit"
          form="room"
          [disabled]="!!question()"
          [loading]="change.sending()"
        >
          {{ room() ? 'Enregistrer' : 'Créer la salle' }}
        </button>
      </ng-container>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomPanel {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  protected readonly change = injectChange();

  readonly plan = input.required<RoomPlan>();

  /** Null for a new room */
  readonly room = input<Room | null>(null);

  /** Gives what to tell the person */
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly name = linkedSignal(() => this.room()?.name ?? '');
  protected readonly siteId = linkedSignal(
    () => this.room()?.siteId ?? this.plan().sites.at(0)?.id ?? '',
  );
  protected readonly typeIds = linkedSignal(() => this.room()?.typeIds ?? []);
  protected readonly capacity = linkedSignal(() =>
    String(this.room()?.capacity ?? ''),
  );
  protected readonly question = signal<'close' | 'delete' | null>(null);

  protected readonly twin = computed(() => {
    const [name, siteId] = [this.name().trim(), this.siteId()];
    const { rooms, sites } = this.plan();
    if (!name || !findTwin(rooms, { id: this.room()?.id, name, siteId }))
      return '';
    return `« ${name} » existe déjà${sites.length > 1 ? ' sur ce site' : ''}.`;
  });

  protected ask(question: 'close' | 'delete') {
    this.change.problem.set('');
    this.question.set(question);
    this.focus('.gadia-close-question, gadia-delete-question');
  }

  protected save() {
    const name = this.name().trim();
    if (!name) return this.change.problem.set('Donnez un nom à la salle.');
    if (this.twin()) return;
    const values = {
      siteId: this.siteId() || null,
      typeIds: this.typeIds(),
      capacity: readCapacity(this.capacity()),
    };
    const room = this.room();
    if (!room)
      return this.change.send(
        this.api.call('rooms.create', { body: { ...values, names: [name] } }),
        () => this.saved.emit(`${name} est créée.`),
      );
    this.change.send(
      this.api.call('rooms.update', {
        params: { id: room.id },
        body: { ...values, name },
      }),
      () => this.saved.emit(`${name} est enregistrée.`),
    );
  }

  protected setActive({ id, name }: Room, isActive: boolean) {
    this.change.send(
      this.api.call('rooms.update', { params: { id }, body: { isActive } }),
      () =>
        this.saved.emit(
          isActive
            ? `${name} est de nouveau en service.`
            : `${name} est hors service.`,
        ),
    );
  }

  protected remove({ id, name }: Room) {
    this.change.send(
      this.api.call('rooms.remove', { params: { id } }),
      () => this.saved.emit(`${name} est supprimée.`),
      (failure: ApiFailure) => {
        this.question.set(null);
        return failure.code === 'E_IN_USE'
          ? 'Cette salle est utilisée : elle ne peut pas être supprimée. Mettez-la plutôt hors service.'
          : describeFailure(failure);
      },
    );
  }
}
