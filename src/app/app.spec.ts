import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { formatMoment } from '@shared/dates';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const LOGIN = '/api/auth/login';
const CHECK = '/api/auth/activation/check';
const ACTIVATE = '/api/auth/activation';
const DEVICES = '/api/account/sessions';
const EVENTS = '/api/account/events';
const PASSWORD = '/api/account/password';
const MFA = '/api/account/mfa';
const NO_MFA = {
  isEnabled: false,
  isRequired: false,
  isOffered: false,
  backupCodes: 0,
};

const DEVICE = {
  id: 'here',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/140.0',
  isShared: false,
  createdAt: '2026-12-01T08:00:00.000Z',
  lastSeenAt: '2026-12-02T08:00:00.000Z',
  isCurrent: true,
};
const OTHER = { ...DEVICE, id: 'other', userAgent: null, isCurrent: false };
const EVENT = {
  id: 'e1',
  kind: 'signed_in',
  isByOther: false,
  address: null,
  userAgent: DEVICE.userAgent,
  createdAt: '2026-12-02T08:00:00.000Z',
};

const CLOSE_THIS = 'Déconnecter cet appareil, Firefox sur Windows';
const CLOSE_OTHER = `Déconnecter Appareil inconnu, dernière activité le ${formatMoment(OTHER.lastSeenAt)}`;

describe('App', () => {
  let app: TestApp;

  const address = () => TestBed.inject(Location).path() || '/';
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const startSignedOut = async (url: string) => {
    await app.refuse(SESSION, 401, 'E_SIGNED_OUT');
    await go(url);
  };

  beforeEach(() => (app = new TestApp()));

  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  describe('start', () => {
    it('shows the state of the server when it does not answer', async () => {
      await app.cut(SESSION);
      await app.cut('/api');
      await app.cut('/api/health/ready');
      expect(app.title()).toBe('Serveur indisponible');
      expect(app.text()).toContain('Le serveur ne répond pas.');

      await app.click('Réessayer');
      await app.cut('/api');
      await app.cut('/api/health/ready');
      await app.answer(SESSION, PAUL);
      expect(app.title()).toContain('Tableau de bord');
      expect(document.activeElement).toBe(app.element.querySelector('h1'));
    });

    it('asks to sign in, then goes back to the page', async () => {
      await startSignedOut('/compte');
      expect(address()).toBe('/connexion?retour=%2Fcompte');
      expect(app.text()).toContain('Connectez-vous pour continuer.');
      expect(document.title).toBe('Connexion – Gadia');
    });

    it('shows the logo, with the name read aloud', async () => {
      const nameOf = () =>
        app.element.querySelector('svg[role=img]')?.getAttribute('aria-label');
      await startSignedOut('/connexion');
      expect(nameOf()).toBe('Gadia');
      app.type('Identifiant', 'paul.martin');
      app.type('Mot de passe', 'une phrase courte');
      await app.click('Se connecter');
      await app.answer(LOGIN, PAUL);
      expect(nameOf()).toBe('Gadia');
    });

    it('does not ask a signed in person to sign in', async () => {
      await app.answer(SESSION, PAUL);
      await go('/connexion');
      expect(address()).toBe('/');
    });

    it('says that a page does not exist', async () => {
      await startSignedOut('/rien');
      expect(app.title()).toBe('Page introuvable');
    });

    it('says that a page could not be downloaded, then opens it again', async () => {
      await startSignedOut('/connexion');
      const router = TestBed.inject(Router);
      router.resetConfig([
        {
          path: 'activation',
          loadComponent: () => Promise.reject(new Error('Failed to fetch')),
        },
        ...router.config,
      ]);
      await app.click('Activer mon compte');
      expect(app.title()).toBe('Page indisponible');
      expect(document.activeElement).toBe(app.element.querySelector('h1'));
      await app.click('Réessayer');
      expect(app.page.open).toHaveBeenCalledOnceWith('/activation');
      await go('/mot-de-passe-oublie');
      expect(app.title()).toBe('Mot de passe oublié');
    });

    it('moves the focus to the title of the new page', async () => {
      await startSignedOut('/connexion');
      await app.click('Mot de passe oublié');
      expect(app.title()).toBe('Mot de passe oublié');
      expect(document.activeElement).toBe(app.element.querySelector('h1'));
    });
  });

  describe('sign-in', () => {
    const fill = () => {
      app.type('Identifiant', 'paul.martin');
      app.type('Mot de passe', 'une phrase courte');
    };

    it('signs in once, even with a double click', async () => {
      await startSignedOut('/connexion?retour=/compte');
      fill();
      app.field('Ordinateur partagé').click();
      app.button('Se connecter').click();
      await app.click('Se connecter');
      const request = app.http.expectOne(LOGIN);
      expect(request.request.body).toEqual({
        login: 'paul.martin',
        password: 'une phrase courte',
        isShared: true,
      });
      request.flush({ success: true, data: PAUL });
      await app.settle();
      expect(address()).toBe('/compte');
      app.http.match(() => true);
    });

    it('never follows a link to another site', async () => {
      await startSignedOut('/connexion?retour=https://example.org');
      fill();
      await app.click('Se connecter');
      await app.answer(LOGIN, PAUL);
      expect(address()).toBe('/');
    });

    it('asks for what is missing, without calling the API', async () => {
      await startSignedOut('/connexion');
      await app.click('Se connecter');
      expect(app.text()).toContain('Indiquez votre identifiant.');
      expect(document.activeElement).toBe(app.field('Identifiant'));
    });

    it('empties the password after a refusal', async () => {
      await startSignedOut('/connexion');
      fill();
      await app.click('Se connecter');
      await app.refuse(LOGIN, 401, 'E_WRONG_CREDENTIALS');
      expect(app.text()).toContain('Identifiant ou mot de passe incorrect.');
      expect(app.field('Identifiant').value).toBe('paul.martin');
      expect(app.field('Mot de passe').value).toBe('');
      expect(document.activeElement).toBe(app.field('Mot de passe'));
    });

    it('keeps the password when the network is cut', async () => {
      await startSignedOut('/connexion');
      fill();
      await app.click('Se connecter');
      await app.cut(LOGIN);
      expect(app.text()).toContain('Gadia ne répond pas.');
      expect(app.text()).not.toContain('incorrect');
      expect(app.field('Mot de passe').value).toBe('une phrase courte');
    });

    it('says how long to wait after too many attempts', async () => {
      await startSignedOut('/connexion');
      fill();
      await app.click('Se connecter');
      await app.refuse(LOGIN, 429, 'E_TOO_MANY_ATTEMPTS', { wait: 840 });
      expect(app.text()).toContain('Réessayez dans 14 minutes.');
    });
  });

  describe('activation', () => {
    const reachSecondStep = async () => {
      await startSignedOut('/activation');
      app.type('Identifiant', 'paul.martin');
      app.type('Code', 'abcd-efgh jk');
      await app.click('Vérifier le code');
      const request = app.http.expectOne(CHECK);
      expect(request.request.body.code).toBe('abcd-efgh jk');
      request.flush({ success: true, data: { firstName: 'Paul' } });
      await app.settle();
    };

    it('activates the account in two steps', async () => {
      await reachSecondStep();
      expect(app.title()).toBe('Bonjour Paul');
      expect(document.activeElement).toBe(app.element.querySelector('h1'));
      expect(address()).toBe('/activation');
      app.type('Mot de passe', 'une phrase courte');
      await app.click('Activer mon compte');
      const request = app.http.expectOne(ACTIVATE);
      expect(request.request.body).toEqual({
        login: 'paul.martin',
        code: 'abcd-efgh jk',
        password: 'une phrase courte',
        isShared: false,
      });
      request.flush({ success: true, data: PAUL });
      await app.settle();
      expect(address()).toBe('/');
    });

    it('explains why a password is refused', async () => {
      await reachSecondStep();
      app.type('Mot de passe', 'court');
      await app.click('Activer mon compte');
      await app.refuse(ACTIVATE, 422, 'E_WEAK_PASSWORD', { rule: 'too_short' });
      expect(app.text()).toContain('Ce mot de passe est trop court.');
      expect(app.title()).toBe('Bonjour Paul');
    });

    it('goes back to the first step when the code has expired', async () => {
      await reachSecondStep();
      app.type('Mot de passe', 'une phrase courte');
      await app.click('Activer mon compte');
      await app.refuse(ACTIVATE, 401, 'E_WRONG_CODE');
      expect(app.title()).toBe('Activer mon compte');
      expect(app.text()).toContain('demandez-en un autre');
      expect(app.field('Identifiant').value).toBe('paul.martin');
      expect(app.field('Code').value).toBe('');
    });
  });

  describe('activation, when the answer is lost', () => {
    it('says that the account may already be active', async () => {
      await startSignedOut('/activation');
      app.type('Identifiant', 'paul.martin');
      app.type('Code', 'abcd');
      await app.click('Vérifier le code');
      await app.answer(CHECK, { firstName: 'Paul' });
      app.type('Mot de passe', 'une phrase courte');
      await app.click('Activer mon compte');
      await app.cut(ACTIVATE);
      await app.click('Activer mon compte');
      await app.refuse(ACTIVATE, 401, 'E_WRONG_CODE');
      expect(app.text()).toContain('Votre compte est peut-être déjà activé.');
      expect(app.text()).not.toContain('incorrect');
    });
  });

  describe('account', () => {
    const open = async (next: string | null = null) => {
      await app.answer(SESSION, PAUL);
      await go('/compte');
      await app.answer(MFA, NO_MFA);
      await app.answer(DEVICES, [DEVICE, OTHER]);
      await app.answer(EVENTS, { events: [EVENT], next });
    };
    const refreshed = async () => {
      await app.answer(MFA, NO_MFA);
      await app.answer(DEVICES, [DEVICE]);
      await app.answer(EVENTS, { events: [EVENT], next: null });
    };

    it('shows the devices and the activity', async () => {
      await open('before-e1');
      expect(app.text()).toContain('Firefox sur Windows');
      expect(app.text()).toContain('Cet appareil');
      expect(app.text()).toContain('Appareil inconnu');
      await app.click('Voir la suite');
      await app.answer(`${EVENTS}?before=before-e1`, {
        events: [{ ...EVENT, id: 'e2', kind: 'code_issued', isByOther: true }],
        next: null,
      });
      expect(app.text()).toContain('Connexion');
      expect(app.text()).toContain(
        'Code d’activation créé par l’établissement',
      );
      expect(() => app.button('Voir la suite')).toThrow();
    });

    it('changes the password', async () => {
      await open();
      app.type('Mot de passe actuel', 'une phrase courte');
      app.type('Nouveau mot de passe', 'une autre phrase');
      await app.click('Changer le mot de passe');
      const request = app.http.expectOne(PASSWORD);
      expect(request.request.body).toEqual({
        currentPassword: 'une phrase courte',
        newPassword: 'une autre phrase',
      });
      request.flush({ success: true, data: null });
      await app.settle();
      await refreshed();
      expect(app.text()).toContain('Mot de passe changé.');
      expect(app.field('Mot de passe actuel').value).toBe('');
    });

    it('stays here when the current password is wrong', async () => {
      await open();
      app.type('Mot de passe actuel', 'faux');
      app.type('Nouveau mot de passe', 'une autre phrase');
      await app.click('Changer le mot de passe');
      await app.refuse(PASSWORD, 401, 'E_WRONG_CREDENTIALS');
      expect(app.text()).toContain('Ce mot de passe est incorrect.');
      expect(address()).toBe('/compte');
      expect(app.page.open).not.toHaveBeenCalled();
    });

    it('says that a lost change may have been made', async () => {
      await open();
      app.type('Mot de passe actuel', 'une phrase courte');
      app.type('Nouveau mot de passe', 'une autre phrase');
      await app.click('Changer le mot de passe');
      await app.cut(PASSWORD);
      await app.click('Changer le mot de passe');
      await app.refuse(PASSWORD, 401, 'E_WRONG_CREDENTIALS');
      expect(app.text()).toContain('a peut-être déjà été changé');
    });

    it('hides everything as soon as the session is over', async () => {
      await open();
      await app.click(CLOSE_OTHER);
      await app.refuse(`${DEVICES}/other`, 401, 'E_SIGNED_OUT');
      expect(app.page.open).toHaveBeenCalledOnceWith(
        '/connexion?retour=%2Fcompte',
      );
      expect(app.text()).not.toContain('Firefox');
      expect(app.text()).not.toContain('Une erreur');
    });

    it('reads the same part of the activity again after a cut', async () => {
      await open('before-e1');
      await app.click('Voir la suite');
      await app.cut(`${EVENTS}?before=before-e1`);
      app.button('Réessayer').click();
      await app.click('Réessayer');
      await app.answer(`${EVENTS}?before=before-e1`, {
        events: [{ ...EVENT, id: 'e2', kind: 'signed_out' }],
        next: null,
      });
      expect(document.activeElement?.textContent).toContain('Déconnexion');
    });

    it('reads the new activity again when a refresh is cut', async () => {
      await open('before-e1');
      await app.click(CLOSE_OTHER);
      await app.answer(`${DEVICES}/other`, null);
      await app.answer(MFA, NO_MFA);
      await app.answer(DEVICES, [DEVICE]);
      await app.cut(EVENTS);
      await app.click('Réessayer');
      await app.answer(EVENTS, { events: [EVENT], next: null });
    });

    it('closes one device', async () => {
      await open();
      await app.click(CLOSE_OTHER);
      await app.answer(`${DEVICES}/other`, null);
      await refreshed();
      expect(app.text()).not.toContain('Appareil inconnu');
      expect(document.activeElement?.textContent?.trim()).toBe('Mes appareils');
    });

    it('signs out when this device is closed', async () => {
      await open();
      await app.click(CLOSE_THIS);
      await app.answer('/api/auth/logout', null);
      expect(app.text()).not.toContain('Firefox');
      expect(app.text()).not.toContain('Appareil déconnecté');
      expect(app.page.open).toHaveBeenCalledOnceWith('/connexion');
    });

    it('closes the other devices only after a confirmation', async () => {
      await open();
      await app.click('Déconnecter tous les autres appareils');
      app.http.expectNone(DEVICES);
      await app.click('Déconnecter les appareils');
      const request = app.http.expectOne(DEVICES);
      expect(request.request.method).toBe('DELETE');
      request.flush({ success: true, data: null });
      await app.settle();
      await refreshed();
      expect(app.element.querySelector('dialog')?.open).toBeFalsy();
    });

    it('says that the person is still signed in after a cut', async () => {
      await open();
      await app.click('Se déconnecter');
      await app.cut('/api/auth/logout');
      expect(app.text()).toContain('Vous êtes toujours connecté.');
      expect(app.page.open).not.toHaveBeenCalled();
    });
  });
});
