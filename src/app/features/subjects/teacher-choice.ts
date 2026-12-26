import {
  ChangeDetectionStrategy,
  Component,
  inject,
  model,
  signal,
} from '@angular/core';
import { AeAvatar, AeButton, AeIconButton } from '@gadia/aether-ui';
import { map } from 'rxjs';

import { ApiClient } from '@core/api-client';
import { describeFound, FoundTeacher } from '@shared/course-texts';
import { injectFocus } from '@shared/focus';
import { NameSearch } from '@shared/name-search';
import { nameOf } from '@shared/person-name';

/**
 * Who can teach a subject. They are offered first when a class needs a teacher; being here
 * shows them no pupil.
 */
@Component({
  selector: 'gadia-teacher-choice',
  imports: [AeAvatar, AeButton, AeIconButton, NameSearch],
  template: `
    <h3 class="ae-subheading">Professeurs</h3>
    <p class="ae-small ae-muted">
      Cette liste aide à choisir. Elle ne donne accès à aucun élève : seul un
      enseignement le fait.
    </p>
    @if (chosen().length) {
      <ul class="gadia-picks" aria-label="Professeurs de la matière">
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
      <p class="ae-ui ae-muted">Aucun professeur pour l’instant.</p>
    }
    @if (isSearching()) {
      <div class="gadia-member gadia-member--search">
        <gadia-name-search
          label="Ajouter un professeur"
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
        Ajouter un professeur
      </button>
    }
  `,
  host: { class: 'flex flex-col gap-2 pt-1' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherChoice {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();

  readonly chosen = model.required<FoundTeacher[]>();
  protected readonly isSearching = signal(false);
  protected readonly nameOf = nameOf;
  protected readonly describeFound = describeFound;

  protected readonly find = (search: string) => {
    const known = new Set(this.chosen().map(({ id }) => id));
    return this.api
      .call('teachers.index', { query: { search } })
      .pipe(map((people) => people.filter(({ id }) => !known.has(id))));
  };

  protected open() {
    this.isSearching.set(true);
    this.focus('.gadia-member--search');
  }

  protected close() {
    this.isSearching.set(false);
    this.focus('h3');
  }

  protected add(person: FoundTeacher) {
    this.chosen.update((people) => [...people, person]);
    this.close();
  }

  protected remove(id: string) {
    this.chosen.update((people) => people.filter((one) => one.id !== id));
    this.focus('h3');
  }
}
