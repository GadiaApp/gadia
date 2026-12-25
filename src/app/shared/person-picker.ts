import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeInput,
  AeSearchField,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { injectFocus } from '@shared/focus';
import { listedName, nameOf } from '@shared/person-name';
import { ROLE_NAMES } from '@shared/roles';

const TYPING_MS = 250;
const SHORTEST_SEARCH = 2;
const SHOWN = 8;

type Found = Response<'people.index'>['people'][number];

interface NewPerson {
  firstName: string;
  lastName: string;
  contactEmail: string | null;
  phone: string | null;
}

/** Somebody the school knows, or somebody to create */
export interface Picked {
  name: string;
  who: { personId: string } | { person: NewPerson };
}

/**
 * Finds a person, or describes a new one. The people who already have the same name are shown
 * first, so that nobody is created twice.
 */
@Component({
  selector: 'gadia-person-picker',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeInput,
    AeSearchField,
    ReactiveFormsModule,
  ],
  templateUrl: './person-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonPicker {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();

  /** People who cannot be picked */
  readonly excluded = input<readonly string[]>([]);

  protected readonly text = signal('');
  protected readonly isNew = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    firstName: '',
    lastName: '',
    contactEmail: '',
    phone: '',
  });
  private readonly typed = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly known = signal<Found | null>(null);
  protected readonly isSomebodyElse = signal(false);
  protected readonly problem = signal('');

  /** The last answer, with the question it belongs to */
  private readonly answer = signal<{ search: string; people: Found[] } | null>(
    null,
  );
  private readonly search = computed(() => {
    if (!this.isNew()) return this.text().trim();
    const { firstName = '', lastName = '' } = this.typed();
    const names = [firstName.trim(), lastName.trim()];
    return names.every(Boolean) ? names.join(' ') : '';
  });

  /** Null until the API has answered about the text of the moment */
  private readonly found = computed(() => {
    const answer = this.answer();
    if (!answer || answer.search !== this.search()) return null;
    return answer.people.filter(({ id }) => !this.excluded().includes(id));
  });
  protected readonly shown = computed(
    () => this.found()?.slice(0, SHOWN) ?? null,
  );
  protected readonly hasMore = computed(
    () => (this.found()?.length ?? 0) > SHOWN,
  );

  readonly picked = computed<Picked | null>(() => {
    const known = this.known();
    if (known) return { who: { personId: known.id }, name: nameOf(known) };
    const found = this.found();
    if (!this.isNew() || !found) return null;
    if (found.length && !this.isSomebodyElse()) return null;
    const { firstName, lastName, contactEmail, phone } = this.typed();
    const person = {
      firstName: firstName!.trim(),
      lastName: lastName!.trim(),
      contactEmail: contactEmail?.trim() || null,
      phone: phone?.trim() || null,
    };
    return { who: { person }, name: nameOf(person) };
  });

  protected readonly listedName = listedName;

  constructor() {
    effect((onCleanup) => {
      const search = this.search();
      untracked(() => this.isSomebodyElse.set(false));
      if (search.length < SHORTEST_SEARCH) return;
      const waiting = setTimeout(() => {
        const asked = this.ask(search);
        onCleanup(() => asked.unsubscribe());
      }, TYPING_MS);
      onCleanup(() => clearTimeout(waiting));
    });
  }

  private ask(search: string) {
    return this.api.call('people.index', { query: { search } }).subscribe({
      next: ({ people }) => {
        this.problem.set('');
        this.answer.set({ search, people });
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected choose(person: Found) {
    this.known.set(person);
    this.focus('[data-known] button');
  }

  protected describe({ roles }: Found) {
    return roles.map((role) => ROLE_NAMES[role]).join(', ') || 'Aucun rôle';
  }
}
