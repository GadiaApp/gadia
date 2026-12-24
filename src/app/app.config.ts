import { provideHttpClient } from '@angular/common/http';
import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import {
  provideRouter,
  TitleStrategy,
  withComponentInputBinding,
  withDisabledInitialNavigation,
  withRouterConfig,
} from '@angular/router';

import { TabTitle } from '@core/tab-title';

import { routes } from './app.routes';

/**
 * The first page is chosen by App, once the API has said who is signed in.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withDisabledInitialNavigation(),
      withRouterConfig({ resolveNavigationPromiseOnError: true }),
    ),
    provideHttpClient(),
    { provide: TitleStrategy, useExisting: TabTitle },
  ],
};
