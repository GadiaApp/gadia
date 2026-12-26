import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { AeIcon } from '@gadia/aether-ui';

import { Period } from '@shared/dates';

import {
  Closure,
  findProblems,
  Level,
  nameLevels,
  placeDays,
  placeMonths,
  PlanDraft,
  Span,
} from './calendar';

/** Width that a letter takes on the drawing, in percent */
const LETTER = 0.75;

/** "1er", from "1er trimestre", and "2", from "Trimestre 2" */
const shorten = (name: string) =>
  name.split(' ').find((word) => /^\d/.test(word)) ?? name;

/**
 * Hides the names that would be written over the one before.
 */
function nameClosures(bars: (Span & { name: string })[]) {
  let end = -1;
  return bars.filter(({ name, left }) => {
    const isFree = left > end;
    if (isFree) end = left + name.length * LETTER;
    return isFree;
  });
}

/**
 * The year on one drawing: the terms of each level, and the days without lessons. It only
 * repeats the lists of the page, so a screen reader skips it.
 */
@Component({
  selector: 'gadia-year-timeline',
  imports: [AeIcon],
  template: `
    <section class="ae-card gadia-timeline" aria-labelledby="timeline-title">
      <div class="flex flex-col gap-0.5">
        <h2 id="timeline-title" class="ae-heading">L’année en un coup d’œil</h2>
        <p class="ae-small ae-muted">
          Les mêmes dates sont écrites dans les listes en dessous.
        </p>
      </div>
      <div aria-hidden="true" class="flex flex-col gap-3 md:gap-2.5">
        <div class="gadia-timeline-row">
          <span class="gadia-timeline-label hidden md:block"></span>
          <span class="relative block h-[18px] flex-1">
            @for (month of months(); track $index) {
              <span
                class="gadia-timeline-month ae-caption ae-muted"
                [style.left.%]="month.left"
                ><span class="hidden md:inline">{{ month.name }}</span
                ><span class="uppercase md:hidden">{{
                  month.name[0]
                }}</span></span
              >
            }
          </span>
        </div>
        @for (row of rows(); track $index) {
          <div class="gadia-timeline-row">
            <span class="gadia-timeline-label">
              <span class="ae-small ae-strong">{{ row.levels }}</span>
              <span class="ae-caption ae-muted">{{ row.name }}</span>
            </span>
            <span class="gadia-timeline-track">
              @for (bar of row.terms; track $index) {
                <span
                  class="gadia-timeline-term ae-small ae-strong"
                  [style.left.%]="bar.left"
                  [style.width.%]="bar.width"
                  ><span class="hidden md:inline">{{ bar.name }}</span
                  ><span class="md:hidden">{{ bar.short }}</span></span
                >
              }
              @for (bar of row.conflicts; track $index) {
                <span
                  class="gadia-timeline-conflict"
                  [style.left.%]="bar.left"
                  [style.width.%]="bar.width"
                ></span>
              }
            </span>
          </div>
        }
        @for (level of alone(); track level.id) {
          <div class="gadia-timeline-row">
            <span class="gadia-timeline-label ae-small ae-strong">{{
              level.name
            }}</span>
            <span class="gadia-timeline-track">
              <span class="gadia-timeline-missing ae-small ae-strong"
                ><ae-icon name="warning" weight="fill" size="sm" />Sans
                découpage</span
              >
            </span>
          </div>
        }
        @if (closed().length) {
          <div class="gadia-timeline-row">
            <span class="gadia-timeline-label ae-small ae-strong"
              >Fermetures</span
            >
            <span class="gadia-timeline-track gadia-timeline-track--thin">
              @for (bar of closed(); track $index) {
                <span
                  class="gadia-timeline-closure"
                  [style.left.%]="bar.left"
                  [style.width.%]="bar.width"
                ></span>
              }
            </span>
          </div>
          <div class="gadia-timeline-row gadia-timeline-names">
            <span class="gadia-timeline-label"></span>
            <span class="relative block h-4 flex-1 overflow-hidden">
              @for (bar of named(); track $index) {
                <span
                  class="ae-caption ae-muted absolute whitespace-nowrap"
                  [style.left.%]="bar.left"
                  >{{ bar.name }}</span
                >
              }
            </span>
          </div>
        }
      </div>
    </section>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearTimeline {
  readonly year = input.required<Period>();
  readonly plans = input.required<PlanDraft[]>();
  readonly closures = input.required<Closure[]>();
  readonly levels = input.required<Level[]>();

  /** Levels without any plan */
  readonly alone = input.required<Level[]>();

  protected readonly months = computed(() => placeMonths(this.year()));

  protected readonly rows = computed(() => {
    const year = this.year();
    return this.plans()
      .filter(({ levelIds }) => levelIds.length)
      .map(({ name, levelIds, terms }) => ({
        name,
        levels: nameLevels(this.levels(), levelIds),
        terms: terms
          .filter(({ startsOn, endsOn }) => startsOn && startsOn <= endsOn)
          .map((term) => ({
            name: term.name,
            short: shorten(term.name),
            ...placeDays(term, year),
          })),
        conflicts: findProblems(terms, year).flatMap(({ shared }) =>
          shared ? placeDays(shared, year, 1.2) : [],
        ),
      }));
  });

  protected readonly closed = computed(() =>
    this.closures().map((closure) => ({
      name: closure.name,
      ...placeDays(closure, this.year(), 0.7),
    })),
  );
  protected readonly named = computed(() => nameClosures(this.closed()));
}
