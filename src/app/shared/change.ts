import { inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';

/**
 * Sends the changes of a form one at a time, and keeps the reason of the last refusal.
 */
export function injectChange() {
  const proof = inject(Proof);
  const sending = signal(false);
  const problem = signal('');

  function send<Result>(
    change: Observable<Result>,
    finish: (result: Result) => void,
    describe: (failure: ApiFailure) => string = describeFailure,
  ) {
    if (sending()) return;
    problem.set('');
    sending.set(true);
    proof.before(change).subscribe({
      next: (result) => {
        sending.set(false);
        finish(result);
      },
      error: (failure: ApiFailure) => {
        sending.set(false);
        problem.set(describe(failure));
      },
      complete: () => sending.set(false),
    });
  }

  return { sending: sending.asReadonly(), problem, send };
}
