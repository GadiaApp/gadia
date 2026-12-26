import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { AeButton, AeFooter, AeModal } from '@gadia/aether-ui';

import { NameList } from './name-list';
import { RoomPlan } from './room-list';

/**
 * The sites and the types of room of the school. A school with one address does not see its site.
 */
@Component({
  selector: 'gadia-room-settings',
  imports: [AeButton, AeFooter, AeModal, NameList],
  template: `
    <ae-modal
      class="gadia-panel"
      description="Les noms s’enregistrent pendant la saisie."
      [heading]="hasSites() ? 'Sites et types de salle' : 'Types de salle'"
      [open]="true"
      (openChange)="$event || closed.emit()"
    >
      <div class="flex flex-col gap-6">
        @if (hasSites()) {
          <gadia-name-list
            kind="sites"
            [rows]="sites()"
            (changed)="changed.emit()"
          />
        }
        <gadia-name-list
          kind="room_types"
          mayBeEmpty
          [rows]="types()"
          (changed)="changed.emit()"
        />
        <p class="ae-small ae-muted">
          Un site ou un type qui a des salles ne peut pas être supprimé. Changez
          d’abord ses salles.
        </p>
        @if (plan().sites.length === 1 && !isAdding()) {
          <div class="flex flex-col gap-2 border-t border-border pt-4">
            <p class="ae-ui ae-muted">
              Votre établissement a des salles à une autre adresse ?
            </p>
            <button
              aeButton
              size="sm"
              class="self-start"
              (click)="isAdding.set(true)"
            >
              Ajouter une adresse
            </button>
          </div>
        }
      </div>
      <button aeFooter aeButton variant="primary" (click)="closed.emit()">
        Terminer
      </button>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomSettings {
  readonly plan = input.required<RoomPlan>();
  readonly changed = output<void>();
  readonly closed = output<void>();

  /** The names of the sites are only useful once there are two of them */
  protected readonly isAdding = signal(false);
  protected readonly hasSites = computed(
    () => this.plan().sites.length > 1 || this.isAdding(),
  );
  protected readonly sites = computed(() => {
    const { rooms, sites } = this.plan();
    return sites.map(({ id, name }) => ({
      id,
      name,
      rooms: rooms.filter(({ siteId }) => siteId === id).length,
    }));
  });
  protected readonly types = computed(() => {
    const { rooms, types } = this.plan();
    return types.map(({ id, name }) => ({
      id,
      name,
      rooms: rooms.filter(({ typeIds }) => typeIds.includes(id)).length,
    }));
  });
}
