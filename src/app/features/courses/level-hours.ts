import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeFooter,
  AeInput,
  AeModal,
  AeSkeletonRows,
} from '@gadia/aether-ui';
import { forkJoin } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { Course } from '@shared/course-texts';
import { readHours, writeHours } from '@shared/hours';
import { counted } from '@shared/texts';

interface Subject {
  id: string;
  name: string;
  courses: Course[];
}

interface Cell {
  key: string;
  subjectId: string;
  levelId: string;
  label: string;

  /** The duration that all the classes of the level share, or empty */
  hours: string;
  isMixed: boolean;
}

const HELP = 'écrivez la durée en heures, par exemple 1,5.';

/**
 * Sets the hours of each subject for whole levels. Only what is written changes. A course
 * that gathers several levels is left to its own window.
 */
@Component({
  selector: 'gadia-level-hours',
  imports: [AeBanner, AeButton, AeFooter, AeInput, AeModal, AeSkeletonRows],
  template: `
    <ae-modal
      heading="Durées par niveau"
      description="En heures par semaine, pour toutes les classes et tous les groupes du niveau."
      width="42rem"
      [open]="true"
      (openChange)="$event || closed.emit()"
    >
      <div class="flex flex-col gap-4">
        @if (problem()) {
          <ae-banner tone="danger">{{ problem() }}</ae-banner>
        }
        @if (rows(); as list) {
          <div class="flex flex-col">
            @for (row of list; track row.id) {
              <fieldset class="gadia-hours">
                <legend class="ae-ui ae-strong">{{ row.name }}</legend>
                @for (cell of row.cells; track cell.key) {
                  <label class="flex flex-col gap-1">
                    <span class="ae-small ae-muted">{{ cell.level }}</span>
                    <input
                      #field
                      aeInput
                      class="gadia-duration"
                      inputmode="decimal"
                      autocomplete="off"
                      maxlength="6"
                      [attr.aria-label]="cell.label"
                      [placeholder]="cell.isMixed ? 'Variable' : ''"
                      [value]="written().get(cell.key) ?? cell.hours"
                      (input)="write(cell.key, field.value)"
                    />
                  </label>
                }
              </fieldset>
            }
          </div>
          <p class="ae-small ae-muted">
            Seules les cases que vous modifiez changent. « Variable » veut dire
            que les classes de ce niveau n’ont pas toutes la même durée. Vous
            pourrez toujours changer celle d’une seule classe.
          </p>
        } @else if (!problem()) {
          <ae-skeleton-rows [rows]="6" />
        }
      </div>
      <ng-container aeFooter>
        <button aeButton (click)="closed.emit()">Annuler</button>
        <button
          aeButton
          variant="primary"
          [loading]="sending()"
          (click)="save()"
        >
          Enregistrer
        </button>
      </ng-container>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelHours {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);

  readonly yearId = input.required<string>();
  readonly subjects = input.required<Subject[]>();

  /** Gives the sentence that says what is done */
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly problem = signal('');
  protected readonly sending = signal(false);
  private readonly structure = signal<{
    levels: Response<'levels.index'>;
    levelOf: Map<string, string | undefined>;
  } | null>(null);

  /** What the person has typed, by cell */
  protected readonly written = signal<ReadonlyMap<string, string>>(new Map());

  protected readonly rows = computed(() => {
    const structure = this.structure();
    if (!structure) return null;
    const { levels, levelOf } = structure;
    return this.subjects()
      .map((subject) => ({
        id: subject.id,
        name: subject.name,
        cells: levels.flatMap((level) => {
          const durations = subject.courses
            .filter(
              ({ groups }) =>
                groups.length > 0 &&
                groups.every(({ id }) => levelOf.get(id) === level.id),
            )
            .map(({ weeklyMinutes }) => weeklyMinutes);
          if (!durations.length) return [];
          const isMixed = new Set(durations).size > 1;
          const cell: Cell = {
            key: `${subject.id} ${level.id}`,
            subjectId: subject.id,
            levelId: level.id,
            label: `${subject.name}, ${level.name}`,
            hours: isMixed ? '' : writeHours(durations[0]),
            isMixed,
          };
          return [{ ...cell, level: level.name }];
        }),
      }))
      .filter(({ cells }) => cells.length);
  });

  constructor() {
    effect(() => {
      const id = this.yearId();
      untracked(() => this.read(id));
    });
  }

  private read(id: string) {
    forkJoin({
      levels: this.api.call('levels.index'),
      overview: this.api.call('groups.overview', { params: { id } }),
    }).subscribe({
      next: ({ levels, overview }) =>
        this.structure.set({
          levels,
          levelOf: new Map(
            overview.groups.map((group) => [group.id, group.level?.id]),
          ),
        }),
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected write(key: string, text: string) {
    this.written.update((written) => new Map(written).set(key, text));
  }

  protected save() {
    if (this.sending()) return;
    const changed = (this.rows() ?? [])
      .flatMap(({ cells }) => cells)
      .map((cell) => ({
        ...cell,
        text: this.written().get(cell.key) ?? cell.hours,
      }))
      .filter(({ text, hours }) => text.trim() !== hours);
    if (!changed.length)
      return this.problem.set('Vous n’avez changé aucune durée.');
    const wrong = changed.find(({ text }) => readHours(text) === undefined);
    if (wrong) return this.problem.set(`${wrong.label} : ${HELP}`);
    const hours = changed.map(({ subjectId, levelId, text }) => ({
      subjectId,
      levelId,
      weeklyMinutes: readHours(text) ?? null,
    }));
    this.problem.set('');
    this.sending.set(true);
    this.proof
      .before(
        this.api.call('courses.set_hours', {
          params: { id: this.yearId() },
          body: { hours },
        }),
      )
      .subscribe({
        next: ({ changed: total }) =>
          this.saved.emit(
            total
              ? `${counted(total, 'enseignement')} ${total > 1 ? 'ont' : 'a'} changé.`
              : 'Ces enseignements avaient déjà cette durée.',
          ),
        error: (failure: ApiFailure) => {
          this.sending.set(false);
          this.problem.set(describeFailure(failure));
        },
        complete: () => this.sending.set(false),
      });
  }
}
