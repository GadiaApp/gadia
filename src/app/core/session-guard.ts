import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { readReturnAddress, RETURN_KEY } from './return-address';
import { Session } from './session';

type Step = ReturnType<Session['step']>;

const ENTRANCES = {
  code: '/verification',
  setup: '/double-authentification',
};

/**
 * Sends to the page of the present step, with the address to open at the end.
 */
function pageOf(step: Step, router: Router, target: string) {
  if (step === 'done') return router.parseUrl(target);
  const queryParams = target === '/' ? {} : { [RETURN_KEY]: target };
  const entrance = step ? ENTRANCES[step] : '/connexion';
  return router.createUrlTree([entrance], { queryParams });
}

/**
 * These guards only choose the right page: the API refuses by itself what is not allowed.
 */
export const signedInGuard: CanActivateFn = (_, { url }) => {
  const step = inject(Session).step();
  return step === 'done' || pageOf(step, inject(Router), url);
};

/** Opens an entrance page during some steps only */
const entranceGuard =
  (...steps: Step[]): CanActivateFn =>
  ({ queryParamMap }) => {
    const step = inject(Session).step();
    const target = readReturnAddress(queryParamMap.get(RETURN_KEY));
    return steps.includes(step) || pageOf(step, inject(Router), target);
  };

export const signedOutGuard = entranceGuard(null);
export const codeGuard = entranceGuard('code');
export const setupGuard = entranceGuard('setup', 'done');
