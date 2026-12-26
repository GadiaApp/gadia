import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeInput,
} from '@gadia/aether-ui';

import { ApiClient } from '@core/api-client';
import { injectChange } from '@shared/change';
import { Period } from '@shared/dates';
import { isWideScreen } from '@shared/wide-screen';

import {
  describeDays,
  findProblems,
  hasGapBefore,
  Level,
  nameLevels,
  Plan,
  PlanDraft,
  summarize,
} from './calendar';
import { DeleteQuestion } from './delete-question';

/**
 * The terms of some levels. They change in the card itself, while the drawing of the year
 * follows: the page keeps what is being written.
 */
@Component({
  selector: 'gadia-term-plan-card',
  imports: [AeBanner, AeButton, AeCheckbox, AeField, AeInput, DeleteQuestion],
  template: `
    <div class="flex items-center justify-between gap-3">
      <div class="flex flex-col">
        <h3 class="ae-subheading">{{ plan().name }}</h3>
        <p class="ae-small ae-muted">{{ levelNames() }}</p>
      </div>
      @if (canChange()) {
        <button
          aeButton
          [size]="isWide() ? 'sm' : 'md'"
          [attr.aria-label]="'Modifier ' + plan().name"
          (click)="edit()"
        >
          Modifier
        </button>
      }
    </div>
    @if (draft(); as written) {
      <form
        class="flex flex-col gap-3.5"
        novalidate
        (submit)="$event.preventDefault(); save(written)"
      >
        <fieldset>
          <legend class="ae-label">Niveaux concernés</legend>
          <div class="flex flex-wrap gap-x-5">
            @for (level of levels(); track level.id) {
              <ae-checkbox
                class="flex min-h-[44px] items-center"
                [label]="level.name"
                [hint]="describeMove(level.id, written)"
                [value]="written.levelIds.includes(level.id)"
                (valueChange)="toggle(level.id, $event)"
              />
            }
          </div>
        </fieldset>
        @for (term of written.terms; track $index) {
          <fieldset class="flex flex-col gap-1.5">
            <legend class="ae-ui ae-strong mb-1.5">{{ term.name }}</legend>
            <div class="grid grid-cols-2 gap-2">
              <ae-field label="Début">
                <input
                  #start
                  aeInput
                  type="date"
                  [value]="term.startsOn"
                  [attr.aria-invalid]="!!problemOf($index) || null"
                  (input)="changeTerm($index, { startsOn: start.value })"
                />
              </ae-field>
              <ae-field label="Fin">
                <input
                  #end
                  aeInput
                  type="date"
                  [value]="term.endsOn"
                  (input)="changeTerm($index, { endsOn: end.value })"
                />
              </ae-field>
            </div>
            @if (problemOf($index); as text) {
              <p class="ae-error" role="alert">{{ text }}</p>
            } @else if (hasGapBefore(written.terms, $index)) {
              <p class="ae-small ae-muted">
                Il y a plus d’une semaine sans période avant celle-ci.
              </p>
            }
          </fieldset>
        }
        @if (problems().length) {
          <ae-banner tone="danger" [heading]="summary()">
            Corrigez les dates pour enregistrer.
          </ae-banner>
        }
        @if (change.problem()) {
          <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
        }
        @if (isDeleting()) {
          <gadia-delete-question
            [name]="written.name"
            detail="Ses niveaux n’auront plus de moyennes ni de bulletins."
            [sending]="change.sending()"
            (kept)="isDeleting.set(false)"
            (confirmed)="remove(written)"
          />
        } @else {
          <div class="flex flex-wrap justify-end gap-2">
            @if (written.id) {
              <button
                aeButton
                variant="danger-quiet"
                class="mr-auto"
                (click)="isDeleting.set(true)"
              >
                Supprimer
              </button>
            }
            <button aeButton (click)="draft.set(null)">Annuler</button>
            <button
              aeButton
              variant="primary"
              type="submit"
              [disabled]="problems().length > 0"
              [loading]="change.sending()"
            >
              Enregistrer les dates
            </button>
          </div>
        }
      </form>
    } @else {
      <ul>
        @for (term of plan().terms; track $index) {
          <li
            class="ae-ui flex flex-col gap-x-4 border-t border-border py-2 md:flex-row md:justify-between"
          >
            <span class="ae-strong">{{ term.name }}</span>
            <span class="ae-muted ae-num">{{ describeDays(term) }}</span>
          </li>
        }
      </ul>
    }
  `,
  host: { class: 'ae-card gadia-tight-card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TermPlanCard {
  private readonly api = inject(ApiClient);
  protected readonly change = injectChange();
  protected readonly isWide = isWideScreen();
  protected readonly hasGapBefore = hasGapBefore;
  protected readonly describeDays = describeDays;

  readonly year = input.required<Period & { id: string }>();

  /** What the card shows: the plan as it is written, when it is being changed */
  readonly plan = input.required<PlanDraft>();

  /** The plans as they are saved, to tell which one a level leaves */
  readonly plans = input.required<Plan[]>();
  readonly levels = input.required<Level[]>();
  readonly canChange = input(false);

  /** What is being written in this card, or null */
  readonly draft = model<PlanDraft | null>(null);

  /** Gives what to tell the person */
  readonly saved = output<string>();

  protected readonly isDeleting = signal(false);
  protected readonly levelNames = computed(
    () => nameLevels(this.levels(), this.plan().levelIds) || 'Aucun niveau',
  );
  protected readonly problems = computed(() =>
    findProblems(this.draft()?.terms ?? [], this.year()),
  );
  protected readonly summary = computed(() => summarize(this.problems()));

  protected problemOf = (index: number) =>
    this.problems().find((problem) => problem.index === index)?.text;

  protected edit() {
    this.isDeleting.set(false);
    this.change.problem.set('');
    this.draft.set(this.plan());
  }

  protected describeMove(levelId: string, { id, levelIds }: PlanDraft) {
    const other = this.plans().find(
      (plan) => plan.id !== id && plan.levelIds.includes(levelId),
    );
    if (!other) return undefined;
    const isLeaving = levelIds.includes(levelId);
    return `${isLeaving ? 'Quittera' : 'Suit'} « ${other.name} »`;
  }

  protected toggle(levelId: string, isChosen: boolean) {
    this.draft.update((draft) => {
      if (!draft) return draft;
      const others = draft.levelIds.filter((id) => id !== levelId);
      return { ...draft, levelIds: isChosen ? [...others, levelId] : others };
    });
  }

  protected changeTerm(index: number, dates: Partial<Period>) {
    this.draft.update(
      (draft) =>
        draft && {
          ...draft,
          terms: draft.terms.map((term, at) =>
            at === index ? { ...term, ...dates } : term,
          ),
        },
    );
  }

  protected save({ id, version, ...content }: PlanDraft) {
    if (this.problems().length) return;
    const call = id
      ? this.api.call('term_plans.update', {
          params: { id },
          body: { version, ...content },
        })
      : this.api.call('term_plans.create', {
          params: { id: this.year().id },
          body: content,
        });
    this.change.send<unknown>(call, () =>
      this.finish(`${content.name} : dates enregistrées.`),
    );
  }

  protected remove({ id, name }: PlanDraft) {
    if (!id) return;
    this.change.send(
      this.api.call('term_plans.remove', { params: { id } }),
      () => this.finish(`${name} supprimés.`),
    );
  }

  private finish(text: string) {
    this.draft.set(null);
    this.saved.emit(text);
  }
}
