import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { AeBanner, AeButton, AeIconButton, AeInput } from '@gadia/aether-ui';

import { ApiClient } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { injectChange } from '@shared/change';
import { injectFocus } from '@shared/focus';
import { isWideScreen } from '@shared/wide-screen';

import { Level } from './calendar';
import { DeleteQuestion } from './delete-question';

/** Stands for the level that is being added */
const NEW = 'new';

/**
 * The levels of the school, in the order that every list follows.
 */
@Component({
  selector: 'gadia-level-list',
  imports: [AeBanner, AeButton, AeIconButton, AeInput, DeleteQuestion],
  template: `
    <div class="flex min-h-[44px] items-center justify-between gap-3">
      <div class="flex flex-col">
        <h2 class="ae-heading">Niveaux</h2>
        <p class="ae-small ae-muted">Les listes de Gadia suivent cet ordre.</p>
      </div>
      @if (canChange() && renamingId() !== added) {
        <button
          aeButton
          icon="plus"
          class="flex-none"
          [size]="isWide() ? 'sm' : 'md'"
          (click)="rename(null)"
        >
          Ajouter un niveau
        </button>
      }
    </div>
    @if (change.problem()) {
      <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
    }
    <ol class="ae-card ae-card--flush gap-0">
      @for (level of ordered(); track level.id) {
        <li class="border-b border-border last:border-b-0">
          @if (deletingId() === level.id) {
            <gadia-delete-question
              [name]="level.name"
              detail="Seul un niveau sans classe, sans groupe et sans découpage se supprime."
              [sending]="change.sending()"
              (kept)="deletingId.set(null)"
              (confirmed)="remove(level)"
            />
          } @else if (renamingId() === level.id) {
            <form
              class="flex min-h-[52px] items-center gap-2 py-1 pr-2 pl-4"
              novalidate
              (submit)="$event.preventDefault(); save(level)"
            >
              <input
                #renamed
                aeInput
                class="min-w-0 flex-1"
                maxlength="100"
                autocomplete="off"
                aria-label="Nom du niveau"
                [value]="name()"
                (input)="name.set(renamed.value)"
                (keydown.escape)="renamingId.set(null)"
              />
              <button
                aeIconButton
                icon="trash"
                [label]="'Supprimer ' + level.name"
                (click)="ask(level.id)"
              ></button>
              <button
                aeButton
                type="submit"
                [size]="isWide() ? 'sm' : 'md'"
                [loading]="change.sending()"
              >
                Enregistrer
              </button>
            </form>
          } @else {
            <div class="flex min-h-[52px] items-center gap-1 py-1 pr-2 pl-4">
              <span class="ae-ui ae-strong flex-1">{{ level.name }}</span>
              @if (canChange()) {
                <button
                  aeIconButton
                  icon="pencil-simple"
                  [label]="'Renommer ' + level.name"
                  (click)="rename(level)"
                ></button>
                @if ($first) {
                  <span class="w-[44px]"></span>
                } @else {
                  <button
                    aeIconButton
                    icon="arrow-up"
                    [attr.data-up]="level.id"
                    [label]="'Monter ' + level.name"
                    (click)="move($index, -1)"
                  ></button>
                }
                @if ($last) {
                  <span class="w-[44px]"></span>
                } @else {
                  <button
                    aeIconButton
                    icon="arrow-down"
                    [attr.data-down]="level.id"
                    [label]="'Descendre ' + level.name"
                    (click)="move($index, 1)"
                  ></button>
                }
              }
            </div>
          }
        </li>
      } @empty {
        @if (renamingId() !== added) {
          <li class="ae-ui ae-muted px-4 py-5">
            Aucun niveau. Ajoutez par exemple Seconde, Première et Terminale.
          </li>
        }
      }
      @if (renamingId() === added) {
        <li>
          <form
            class="flex min-h-[52px] flex-wrap items-center gap-2 py-1 pr-2 pl-4"
            novalidate
            (submit)="$event.preventDefault(); save(null)"
          >
            <input
              #created
              aeInput
              class="min-w-0 flex-1"
              maxlength="100"
              autocomplete="off"
              aria-label="Nom du niveau"
              [value]="name()"
              (input)="name.set(created.value)"
            />
            <button
              aeButton
              variant="quiet"
              [size]="isWide() ? 'sm' : 'md'"
              (click)="renamingId.set(null)"
            >
              Annuler
            </button>
            <button
              aeButton
              type="submit"
              [size]="isWide() ? 'sm' : 'md'"
              [loading]="change.sending()"
            >
              Enregistrer
            </button>
          </form>
        </li>
      }
    </ol>
  `,
  host: { class: 'flex flex-col gap-2.5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelList {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  protected readonly change = injectChange();
  protected readonly isWide = isWideScreen();
  protected readonly added = NEW;

  readonly levels = input.required<Level[]>();
  readonly canChange = input(false);

  /** Gives what to tell the person, or nothing when the page already shows it */
  readonly saved = output<string>();

  /** Follows a move before the API answers */
  protected readonly ordered = linkedSignal(() => this.levels());
  protected readonly renamingId = signal<string | null>(null);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly name = signal('');

  protected rename(level: Level | null) {
    this.change.problem.set('');
    this.deletingId.set(null);
    this.name.set(level?.name ?? '');
    this.renamingId.set(level?.id ?? NEW);
    this.focus('form input');
  }

  protected ask(id: string) {
    this.renamingId.set(null);
    this.deletingId.set(id);
    this.focus('gadia-delete-question');
  }

  protected save(level: Level | null) {
    const name = this.name().trim();
    if (!name) return this.change.problem.set('Donnez un nom.');
    if (name === level?.name) return this.renamingId.set(null);
    const call = level
      ? this.api.call('levels.update', {
          params: { id: level.id },
          body: { name },
        })
      : this.api.call('levels.create', { body: { name } });
    this.change.send<unknown>(call, () => {
      this.renamingId.set(null);
      this.saved.emit(
        level ? `Niveau renommé en ${name}.` : `Niveau ${name} ajouté.`,
      );
    });
  }

  protected remove({ id, name }: Level) {
    this.change.send(this.api.call('levels.remove', { params: { id } }), () => {
      this.deletingId.set(null);
      this.saved.emit(`Niveau ${name} supprimé.`);
    });
  }

  /** The focus follows the level, on the arrow that it still has */
  protected move(index: number, step: 1 | -1) {
    if (this.change.sending()) return;
    const levels = [...this.ordered()];
    const [level] = levels.splice(index, 1);
    levels.splice(index + step, 0, level);
    const before = this.ordered();
    this.ordered.set(levels);
    const arrow = step < 0 ? 'up' : 'down';
    const isAtEnd = index + step === (step < 0 ? 0 : levels.length - 1);
    const other = step < 0 ? 'down' : 'up';
    this.focus(`[data-${isAtEnd ? other : arrow}="${level.id}"]`);
    const ids = levels.map(({ id }) => id);
    this.change.send(
      this.api.call('levels.sort', { body: { ids } }),
      () => this.saved.emit(''),
      (failure) => {
        this.ordered.set(before);
        return describeFailure(failure);
      },
    );
  }
}
