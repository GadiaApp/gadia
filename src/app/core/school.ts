import { Injectable, inject, signal } from '@angular/core';

import { ApiClient, Response } from './api-client';

/**
 * Name and logo of the school, known before the sign-in. Without an answer, the pages show the
 * application instead: nobody is stopped by a missing name.
 */
@Injectable({ providedIn: 'root' })
export class School {
  private readonly api = inject(ApiClient);
  private readonly current = signal<Response<'school.show'> | null>(null);

  /** Null until the API has answered or failed */
  readonly identity = this.current.asReadonly();

  load() {
    this.api.call('school.show').subscribe({
      next: (school) => this.current.set(school),
      error: () => this.current.set({ name: null, logo: null }),
    });
  }
}
