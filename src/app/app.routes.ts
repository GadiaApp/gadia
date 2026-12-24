import { Routes } from '@angular/router';

import { signedInGuard, signedOutGuard } from '@core/session-guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Accueil',
    canActivate: [signedInGuard],
    loadComponent: async () => (await import('@features/home/home')).Home,
  },
  {
    path: 'compte',
    title: 'Mon compte',
    canActivate: [signedInGuard],
    loadComponent: async () =>
      (await import('@features/account/account')).AccountPage,
  },
  {
    path: 'connexion',
    title: 'Connexion',
    canActivate: [signedOutGuard],
    loadComponent: async () =>
      (await import('@features/sign-in/sign-in')).SignIn,
  },
  {
    path: 'activation',
    title: 'Activer mon compte',
    canActivate: [signedOutGuard],
    loadComponent: async () =>
      (await import('@features/activation/activation')).Activation,
  },
  {
    path: 'mot-de-passe-oublie',
    title: 'Mot de passe oublié',
    canActivate: [signedOutGuard],
    loadComponent: async () =>
      (await import('@features/forgotten-password/forgotten-password'))
        .ForgottenPassword,
  },
  {
    path: '**',
    title: 'Page introuvable',
    loadComponent: async () =>
      (await import('@features/not-found/not-found')).NotFound,
  },
];
