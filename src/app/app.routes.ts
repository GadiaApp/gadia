import { Routes } from '@angular/router';

import { abilityGuard, loanGuard } from '@core/abilities';
import { codeSheetsGuard } from '@core/code-sheets';
import { keptCodesGuard } from '@core/kept-codes';
import { unsavedGuard } from '@core/unsaved-work';
import {
  codeGuard,
  setupGuard,
  signedInGuard,
  signedOutGuard,
} from '@core/session-guard';
import { passwordLinkGuard } from '@core/password-link';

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
    canDeactivate: [keptCodesGuard],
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
    path: 'verification',
    title: 'Vérification',
    canActivate: [codeGuard],
    loadComponent: async () =>
      (await import('@features/second-step/second-step')).SecondStep,
  },
  {
    path: 'double-authentification',
    title: 'Double authentification',
    canActivate: [setupGuard],
    canDeactivate: [keptCodesGuard],
    loadComponent: async () =>
      (await import('@features/mfa-setup/mfa-setup')).MfaSetup,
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
    path: 'nouveau-mot-de-passe',
    title: 'Nouveau mot de passe',
    canActivate: [passwordLinkGuard],
    runGuardsAndResolvers: 'always',
    loadComponent: async () =>
      (await import('@features/new-password/new-password')).NewPassword,
  },
  {
    path: 'classes',
    title: 'Classes et groupes',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'structure.view' },
    loadComponent: async () =>
      (await import('@features/classes/classes')).Classes,
  },
  {
    path: 'enseignements',
    title: 'Enseignements',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'class.manage' },
    loadComponent: async () =>
      (await import('@features/courses/courses')).Courses,
  },
  {
    path: 'matieres',
    title: 'Matières',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'structure.manage' },
    loadComponent: async () =>
      (await import('@features/subjects/subjects')).Subjects,
  },
  {
    path: 'salles',
    title: 'Salles',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'structure.view' },
    loadComponent: async () => (await import('@features/rooms/rooms')).Rooms,
  },
  {
    path: 'annee',
    title: 'Année scolaire',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'structure.view' },
    loadComponent: async () =>
      (await import('@features/school-year/school-year')).SchoolYearPage,
  },
  {
    path: 'annee/preparer',
    title: 'Préparer l’année suivante',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'class.manage' },
    loadComponent: async () =>
      (await import('@features/next-year/next-year')).NextYear,
  },
  {
    path: 'annee/preparer/eleves',
    title: 'Placer les élèves',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'pupil.enrol' },
    loadComponent: async () =>
      (await import('@features/next-year/place-pupils')).PlacePupils,
  },
  {
    path: 'classes/importer',
    title: 'Importer',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'import.run' },
    loadComponent: async () =>
      (await import('@features/import/import-start')).ImportStart,
  },
  {
    path: 'classes/importer/:id',
    title: 'Importer',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'import.run' },
    loadComponent: async () =>
      (await import('@features/import/import-page')).ImportPage,
  },
  {
    path: 'classes/:id',
    title: 'Classe ou groupe',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'structure.view' },
    loadComponent: async () =>
      (await import('@features/class-sheet/class-sheet')).ClassSheet,
  },
  {
    path: 'personnes',
    title: 'Personnes',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'family_account.manage' },
    loadComponent: async () => (await import('@features/people/people')).People,
  },
  {
    path: 'personnes/codes',
    title: 'Codes à imprimer',
    canActivate: [signedInGuard, abilityGuard],
    canDeactivate: [codeSheetsGuard],
    data: { action: 'family_account.manage' },
    loadComponent: async () => (await import('@features/codes/codes')).Codes,
  },
  {
    path: 'personnes/:id',
    title: 'Fiche',
    canActivate: [signedInGuard, abilityGuard],
    canDeactivate: [unsavedGuard],
    data: { action: 'family_account.manage' },
    loadComponent: async () =>
      (await import('@features/person/person')).PersonPage,
  },
  {
    path: 'personnel',
    title: 'Personnel',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'staff.manage' },
    loadComponent: async () => (await import('@features/staff/staff')).Staff,
  },
  {
    path: 'prets',
    title: 'Prêts de droits',
    canActivate: [signedInGuard, loanGuard],
    loadComponent: async () => (await import('@features/loans/loans')).Loans,
  },
  {
    path: 'journal',
    title: 'Journal',
    canActivate: [signedInGuard, abilityGuard],
    data: { action: 'log.read' },
    loadComponent: async () => (await import('@features/logs/logs')).Logs,
  },
  {
    path: 'reglages',
    title: 'Réglages',
    canActivate: [signedInGuard, abilityGuard],
    canDeactivate: [unsavedGuard],
    data: { action: 'school.update' },
    loadComponent: async () =>
      (await import('@features/settings/settings')).Settings,
  },
  {
    path: 'acces-refuse',
    title: 'Accès refusé',
    canActivate: [signedInGuard],
    loadComponent: async () =>
      (await import('@features/refused/refused')).Refused,
  },
  {
    path: '**',
    title: 'Page introuvable',
    loadComponent: async () =>
      (await import('@features/not-found/not-found')).NotFound,
  },
];
