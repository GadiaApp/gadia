import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { AeBanner, AeButton, AeField, AeSearchField } from '@gadia/aether-ui';
import { Observable } from 'rxjs';

import { ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { listedName } from '@shared/person-name';

const TYPING_MS = 250;
const SHORTEST_SEARCH = 2;
const SHOWN = 8;

export interface FoundName {
  id: string;
  firstName: string;
  lastName: string;
}

/**
 * Finds one person by name, among those that the page knows how to ask for.
 */
@Component({
  selector: 'gadia-name-search',
  imports: [AeBanner, AeButton, AeField, AeSearchField],
  template: `
    @if (problem()) {
      <ae-banner tone="danger">{{ problem() }}</ae-banner>
    }
    <ae-field [label]="label()">
      <ae-search-field
        [label]="label()"
        placeholder="Deux lettres au moins"
        [value]="text()"
        (valueChange)="text.set($event ?? '')"
        (keydown.enter)="$event.preventDefault()"
      />
    </ae-field>
    @if (found(); as people) {
      <p role="status" [class.sr-only]="people.length">
        {{
          people.length
            ? people.length + (people.length > 1 ? ' résultats' : ' résultat')
            : 'Aucun nom ne correspond.'
        }}
      </p>
      @if (people.length) {
        <ul class="flex flex-col gap-2" aria-label="Noms trouvés">
          @for (person of people.slice(0, shown); track person.id) {
            <li>
              <button
                aeButton
                type="button"
                class="gadia-choice"
                (click)="pick(person)"
              >
                {{ listedName(person) }}
                @if (describe()?.(person); as text) {
                  <span class="ae-small ae-muted">{{ text }}</span>
                }
              </button>
            </li>
          }
        </ul>
        @if (people.length > shown) {
          <p class="ae-muted">D’autres noms correspondent : précisez.</p>
        }
      }
    }
  `,
  host: { class: 'flex flex-col gap-3' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NameSearch<Found extends FoundName = FoundName> {
  readonly label = input.required<string>();
  readonly ask = input.required<(search: string) => Observable<Found[]>>();

  /** Tells two people of the same name apart */
  readonly describe = input<(person: Found) => string>();
  readonly picked = output<Found>();

  protected readonly listedName = listedName;
  protected readonly shown = SHOWN;
  protected readonly text = signal('');
  protected readonly problem = signal('');

  /** The last answer, with the question it belongs to */
  private readonly answer = signal<{
    search: string;
    people: Found[];
  } | null>(null);
  protected readonly found = computed(() => {
    const answer = this.answer();
    return answer?.search === this.text().trim() ? answer.people : null;
  });

  constructor() {
    effect((onCleanup) => {
      const search = this.text().trim();
      if (search.length < SHORTEST_SEARCH) return;
      const waiting = setTimeout(() => {
        const asked = this.read(search);
        onCleanup(() => asked.unsubscribe());
      }, TYPING_MS);
      onCleanup(() => clearTimeout(waiting));
    });
  }

  protected pick(person: Found) {
    this.text.set('');
    this.picked.emit(person);
  }

  private read(search: string) {
    return this.ask()(search).subscribe({
      next: (people) => {
        this.problem.set('');
        this.answer.set({ search, people });
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }
}
