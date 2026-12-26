import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { AeAvatar, AeButton, AeIconButton } from '@gadia/aether-ui';
import { map } from 'rxjs';

import { ApiClient } from '@core/api-client';

import { describeFound, FoundTeacher } from './course-texts';
import { injectFocus } from './focus';
import { NameSearch } from './name-search';
import { nameOf } from './person-name';

/** Somebody who is already chosen: only the name counts */
export type ChosenTeacher = Pick<FoundTeacher, 'id' | 'firstName' | 'lastName'>;

/**
 * Chooses several teachers by their names, inside a window. Nothing is sent: the form that
 * holds it saves the list.
 */
@Component({
  selector: 'gadia-teacher-choice',
  imports: [AeAvatar, AeButton, AeIconButton, NameSearch],
  template: `
    <h3 class="ae-subheading">{{ heading() }}</h3>
    @if (help()) {
      <p class="ae-small ae-muted">{{ help() }}</p>
    }
    @if (chosen().length) {
      <ul class="gadia-picks" [attr.aria-label]="heading()">
        @for (person of chosen(); track person.id) {
          <li>
            <ae-avatar decorative [name]="nameOf(person)" />
            <strong class="ae-ui min-w-0 flex-1">{{ nameOf(person) }}</strong>
            <button
              aeIconButton
              type="button"
              icon="x"
              [label]="'Retirer ' + nameOf(person)"
              (click)="remove(person.id)"
            ></button>
          </li>
        }
      </ul>
    } @else {
      <p class="ae-ui ae-muted">{{ empty() }}</p>
    }
    @if (isSearching()) {
      <div class="gadia-member gadia-member--search">
        <gadia-name-search
          [label]="action()"
          [ask]="find"
          [describe]="describeFound"
          (picked)="add($event)"
        />
        <button
          aeButton
          type="button"
          variant="quiet"
          size="sm"
          class="self-start"
          (click)="close()"
        >
          Fermer la recherche
        </button>
      </div>
    } @else {
      <button
        aeButton
        type="button"
        size="sm"
        icon="plus"
        class="self-start"
        (click)="open()"
      >
        {{ action() }}
      </button>
    }
  `,
  host: { class: 'flex flex-col gap-2 pt-1' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherChoice {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();

  readonly heading = input('Professeurs');
  readonly help = input('');
  readonly empty = input('Aucun professeur pour l’instant.');
  readonly action = input('Ajouter un professeur');

  /** Leaves out those who do not work here yet */
  readonly staffOnly = input(false);
  readonly chosen = model.required<ChosenTeacher[]>();
  protected readonly isSearching = signal(false);
  protected readonly nameOf = nameOf;
  protected readonly describeFound = describeFound;

  protected readonly find = (search: string) => {
    const known = new Set(this.chosen().map(({ id }) => id));
    return this.api
      .call('teachers.index', { query: { search } })
      .pipe(
        map((people) =>
          people.filter(
            ({ id, isNew }) => !known.has(id) && !(this.staffOnly() && isNew),
          ),
        ),
      );
  };

  protected open() {
    this.isSearching.set(true);
    this.focus('.gadia-member--search');
  }

  protected close() {
    this.isSearching.set(false);
    this.focus('h3');
  }

  protected add(person: ChosenTeacher) {
    this.chosen.update((people) => [...people, person]);
    this.close();
  }

  protected remove(id: string) {
    this.chosen.update((people) => people.filter((one) => one.id !== id));
    this.focus('h3');
  }
}
