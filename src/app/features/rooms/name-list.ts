import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { AeBanner, AeButton, AeIconButton, AeInput } from '@gadia/aether-ui';

import { ApiClient } from '@core/api-client';
import { injectChange } from '@shared/change';
import { counted, plain } from '@shared/texts';

const TYPING_MS = 700;

/** Something that has a name, and the number of rooms that use it */
export interface Named {
  id: string;
  name: string;
  rooms: number;
}

/** What tells the sites from the types of room */
const KINDS = {
  sites: { title: 'Sites', one: 'site' },
  room_types: { title: 'Types de salle', one: 'type' },
} as const;

/**
 * The sites, or the types of room: their names are saved while typing.
 */
@Component({
  selector: 'gadia-name-list',
  imports: [AeBanner, AeButton, AeIconButton, AeInput],
  template: `
    <h3 class="ae-subheading">{{ words().title }}</h3>
    @if (change.problem()) {
      <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
    }
    <ul class="flex flex-col gap-2">
      @for (row of rows(); track row.id; let index = $index) {
        <li class="flex items-center gap-2">
          <input
            #field
            aeInput
            class="min-w-0 flex-1"
            maxlength="100"
            autocomplete="off"
            [attr.data-id]="row.id"
            [attr.aria-label]="'Nom du ' + words().one + ' ' + (index + 1)"
            [value]="row.name"
            (input)="wait(row, field.value)"
            (change)="rename(row, field.value)"
          />
          <span class="ae-small ae-muted w-[62px]">{{
            counted(row.rooms, 'salle')
          }}</span>
          <span class="w-[44px]">
            @if (!row.rooms && canEmpty()) {
              <button
                aeIconButton
                icon="trash"
                [label]="'Supprimer ' + row.name"
                (click)="remove(row)"
              ></button>
            }
          </span>
        </li>
      }
    </ul>
    <button
      aeButton
      size="sm"
      icon="plus"
      class="self-start"
      [loading]="change.sending()"
      (click)="add()"
    >
      Ajouter un {{ words().one }}
    </button>
  `,
  host: { class: 'flex flex-col gap-2.5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NameList {
  private readonly api = inject(ApiClient);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  protected readonly change = injectChange();
  protected readonly counted = counted;

  readonly kind = input.required<keyof typeof KINDS>();
  readonly rows = input.required<Named[]>();

  /** Whether the last one can go too: a school keeps at least one site */
  readonly mayBeEmpty = input(false, { transform: booleanAttribute });
  readonly changed = output<void>();

  protected readonly words = computed(() => KINDS[this.kind()]);
  protected readonly canEmpty = computed(
    () => this.mayBeEmpty() || this.rows().length > 1,
  );
  private readonly renamed = signal<ReadonlyMap<string, string>>(new Map());
  private typing?: ReturnType<typeof setTimeout>;
  private waiting: (() => void) | null = null;

  /** The name that was just added: the cursor goes there once it is on the screen */
  private awaited: string | null = null;

  constructor() {
    const injector = inject(Injector);
    effect(() => {
      if (this.rows().some(({ id }) => id === this.awaited))
        afterNextRender({ read: () => this.selectNew() }, { injector });
    });
    inject(DestroyRef).onDestroy(() => this.flush());
  }

  private selectNew() {
    const field = this.host.querySelector<HTMLInputElement>(
      `[data-id="${this.awaited}"]`,
    );
    this.awaited = null;
    field?.focus();
    field?.select();
  }

  /** Saves at once what was still waiting for the end of the typing */
  private flush() {
    clearTimeout(this.typing);
    this.waiting?.();
    this.waiting = null;
  }

  protected wait(row: Named, text: string) {
    clearTimeout(this.typing);
    this.waiting = () => this.rename(row, text);
    this.typing = setTimeout(() => this.flush(), TYPING_MS);
  }

  protected rename({ id, name }: Named, text: string) {
    clearTimeout(this.typing);
    this.waiting = null;
    const next = text.trim();
    if (next === (this.renamed().get(id) ?? name)) return;
    if (!next)
      return this.change.problem.set('Un nom ne peut pas rester vide.');
    const isTaken = this.rows().some(
      (row) => row.id !== id && plain(row.name) === plain(next),
    );
    if (isTaken) return this.change.problem.set(`« ${next} » existe déjà.`);
    this.change.send(
      this.api.call(`${this.kind()}.update`, {
        params: { id },
        body: { name: next },
      }),
      () => {
        this.renamed.update((names) => new Map(names).set(id, next));
        this.changed.emit();
      },
    );
  }

  /** The new name is ready to be replaced */
  protected add() {
    const { one } = this.words();
    const names = this.rows().map((row) => plain(row.name));
    const base = `Nouveau ${one}`;
    let name = base;
    for (let count = 2; names.includes(plain(name)); count++)
      name = `${base} ${count}`;
    this.change.send(
      this.api.call(`${this.kind()}.create`, { body: { name } }),
      ({ id }) => {
        this.awaited = id;
        this.changed.emit();
      },
    );
  }

  protected remove({ id }: Named) {
    this.change.send(
      this.api.call(`${this.kind()}.remove`, { params: { id } }),
      () => this.changed.emit(),
    );
  }
}
