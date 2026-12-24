import { inject, Injectable, signal } from '@angular/core';
import {
  catchError,
  Observable,
  Subject,
  switchMap,
  tap,
  throwError,
} from 'rxjs';

import { ApiClient, ApiFailure } from './api-client';

/**
 * Asks who the person is before a grave change, when the API wants it, then makes the change.
 */
@Injectable({ providedIn: 'root' })
export class Proof {
  private readonly api = inject(ApiClient);
  private readonly asked = signal<ApiFailure['needs']>(null);
  private waiting = new Subject<void>();

  /** What the window asks for, or null when it is closed */
  readonly needs = this.asked.asReadonly();

  /**
   * Completes without any value when the person gives up
   */
  before<Result>(change: Observable<Result>): Observable<Result> {
    return change.pipe(
      catchError((failure: ApiFailure) => {
        if (!failure.needs) return throwError(() => failure);
        return this.ask(failure.needs).pipe(
          switchMap(() => this.before(change)),
        );
      }),
    );
  }

  give(body: { code: string } | { password: string }) {
    return this.api.call('mfa.prove', { body }).pipe(
      tap(() => {
        const { waiting } = this;
        this.close();
        waiting.next();
        waiting.complete();
      }),
    );
  }

  giveUp() {
    const { waiting } = this;
    this.close();
    waiting.complete();
  }

  private ask(needs: NonNullable<ApiFailure['needs']>) {
    this.giveUp();
    this.asked.set(needs);
    return this.waiting.asObservable();
  }

  private close() {
    this.waiting = new Subject();
    this.asked.set(null);
  }
}
