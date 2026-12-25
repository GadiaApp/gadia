import { computed, effect, inject, Injectable, signal } from '@angular/core';

import { Abilities } from './abilities';
import { ApiClient, ApiFailure, Response } from './api-client';

export type SchoolYear = Response<'school_years.index'>[number];
export type YearState = SchoolYear['state'];

/** "2026–2027", from "2026-2027" */
export const yearName = ({ name }: { name: string }) => name.replace('-', '–');

/**
 * The years of the school, read once for those who work there. The other people do not see them.
 */
@Injectable({ providedIn: 'root' })
export class SchoolYears {
  private readonly api = inject(ApiClient);
  private readonly abilities = inject(Abilities);
  private readonly known = signal<SchoolYear[] | null>(null);
  private readonly failed = signal<ApiFailure | null>(null);
  private readonly viewedId = signal<string | null>(null);

  /** Null until the API has answered */
  readonly all = this.known.asReadonly();
  readonly failure = this.failed.asReadonly();

  /** Between two years, the next one, or else the last one */
  readonly current = computed(() => {
    const years = this.known() ?? [];
    return (
      years.find(({ state }) => state === 'current') ??
      years.filter(({ state }) => state === 'upcoming').at(-1) ??
      years.at(0) ??
      null
    );
  });

  /** The year of the page, named under the school */
  readonly viewed = computed(() => this.find(this.viewedId()));

  constructor() {
    const canRead = computed(() => this.abilities.can('structure.view'));
    effect(() => {
      if (canRead()) this.load();
    });
  }

  /** The current year when the one asked is unknown */
  find(id: string | null | undefined) {
    return this.known()?.find((year) => year.id === id) ?? this.current();
  }

  /** Null when the page is left */
  view(id: string | null) {
    this.viewedId.set(id);
  }

  load() {
    this.failed.set(null);
    this.api.call('school_years.index').subscribe({
      next: (years) => this.known.set(years),
      error: (failure: ApiFailure) => this.failed.set(failure),
    });
  }
}
