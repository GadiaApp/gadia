import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { RETURN_KEY, readReturnAddress } from './return-address';
import { Session } from './session';

/**
 * These guards only choose the right page: the API refuses by itself what is not allowed.
 */
export const signedInGuard: CanActivateFn = (_, { url }) => {
  if (inject(Session).account()) return true;
  const queryParams = url === '/' ? {} : { [RETURN_KEY]: url };
  return inject(Router).createUrlTree(['/connexion'], { queryParams });
};

export const signedOutGuard: CanActivateFn = ({ queryParamMap }) => {
  if (!inject(Session).account()) return true;
  return inject(Router).parseUrl(
    readReturnAddress(queryParamMap.get(RETURN_KEY)),
  );
};
