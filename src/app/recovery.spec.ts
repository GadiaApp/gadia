import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { formatMoment } from '@shared/dates';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const FORGOTTEN = '/api/auth/password/forgotten';
const CHECK = '/api/auth/password/check';
const RESET = '/api/auth/password/reset';
const RECOVERY = '/api/account/recovery-email';
const CONFIRM = '/api/account/recovery-email/confirm';
const PROOF = '/api/auth/proof';
const MFA = '/api/account/mfa';
const DEVICES = '/api/account/sessions';
const EVENTS = '/api/account/events';

const TOKEN = 'kq3vX0aW8sT5uY2bN7cR4dF1gH6jK9lM_pZ-eQiOwAs';
const LINK = `/nouveau-mot-de-passe#${TOKEN}`;
const SENTENCE = 'une phrase assez courte';
const CODE = 'Code à 6 chiffres';
const NONE = {
  address: null,
  verifiedAt: null,
  usableFrom: null,
  pending: null,
};
const PAST = '2020-01-01T08:00:00.000Z';
const FUTURE = '2090-01-01T08:00:00.000Z';
const KEPT = {
  ...NONE,
  address: 'paul@example.org',
  verifiedAt: PAST,
  usableFrom: PAST,
};

describe('recovery', () => {
  let app: TestApp;

  const address = () => TestBed.inject(Location).path(true) || '/';
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const startSignedOut = async (url: string) => {
    await app.refuse(SESSION, 401, 'E_SIGNED_OUT');
    await go(url);
  };

  const signedIn = async () => {
    await app.answer(SESSION, PAUL);
    await app.answer(RECOVERY, NONE);
  };

  beforeEach(() => {
    app = new TestApp();
    app.school.canSendMail = true;
  });

  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  describe('forgotten password', () => {
    it('only sends to the school when no mail can leave', async () => {
      app.school.canSendMail = false;
      await startSignedOut('/mot-de-passe-oublie');
      expect(() => app.field('Identifiant')).toThrow();
      expect(app.text()).toContain('adressez-vous à la vie scolaire');
      expect(app.button('Utiliser mon code')).toBeTruthy();
    });

    it('asks for a link, without saying whether the account exists', async () => {
      await startSignedOut('/mot-de-passe-oublie');
      expect(app.text()).toContain('adressez-vous à la vie scolaire');
      await app.click('Recevoir un lien');
      expect(app.text()).toContain('Indiquez votre identifiant.');
      app.type('Identifiant', ' paul.martin ');
      app.button('Recevoir un lien').click();
      await app.click('Recevoir un lien');
      const sent = app.http.expectOne(FORGOTTEN);
      expect(sent.request.body).toEqual({ login: 'paul.martin' });
      sent.flush({ success: true, data: null });
      await app.settle();
      expect(app.text()).toContain(
        'Si une adresse est enregistrée depuis plus de 7 jours, un e-mail vient de partir.',
      );
      expect(app.text()).toContain('adressez-vous à la vie scolaire');
    });

    it('says when to try again', async () => {
      await startSignedOut('/mot-de-passe-oublie');
      app.type('Identifiant', 'paul.martin');
      await app.click('Recevoir un lien');
      await app.refuse(FORGOTTEN, 429, 'E_TOO_MANY_ATTEMPTS', { wait: 120 });
      expect(app.text()).toContain('Réessayez dans 2');
      expect(app.text()).not.toContain('vient de partir');
    });
  });

  describe('new password', () => {
    const openLink = async (url = LINK) => {
      await go(url);
      await app.answer(CHECK, { login: 'paul.martin' });
    };
    const openSignedOut = async () => {
      await startSignedOut(LINK);
      await app.answer(CHECK, { login: 'paul.martin' });
    };
    const choose = async () => {
      app.type('Nouveau mot de passe', SENTENCE);
      await app.click('Changer le mot de passe');
    };

    it('takes the link out of the address, then opens the account', async () => {
      const log = spyOn(console, 'log');
      await openSignedOut();
      expect(address()).toBe('/nouveau-mot-de-passe');
      expect(app.title()).toBe('Nouveau mot de passe');
      const kept = JSON.stringify([
        { ...localStorage },
        { ...sessionStorage },
        document.title,
        history.state,
      ]);
      expect(kept + app.element.innerHTML).not.toContain(TOKEN);
      expect(log).not.toHaveBeenCalled();

      app.field('Ordinateur partagé').click();
      await choose();
      const sent = app.http.expectOne(RESET);
      expect(sent.request.body).toEqual({
        token: TOKEN,
        password: SENTENCE,
        isShared: true,
      });
      sent.flush({ success: true, data: PAUL });
      await app.settle();
      expect(address()).toBe('/');
      await app.answer(RECOVERY, NONE);
    });

    it('asks for the code of the phone afterwards', async () => {
      await openSignedOut();
      await choose();
      await app.answer(RESET, { step: 'code' });
      expect(address()).toBe('/verification');
    });

    it('keeps the link after a password refused', async () => {
      await openSignedOut();
      await app.click('Changer le mot de passe');
      expect(app.text()).toContain('Choisissez un mot de passe.');
      await choose();
      await app.refuse(RESET, 422, 'E_WEAK_PASSWORD', { rule: 'too_common' });
      expect(app.text()).toContain('trop courant');
      await choose();
      const again = app.http.expectOne(RESET);
      expect(again.request.body.token).toBe(TOKEN);
      again.flush({ success: true, data: PAUL });
      await app.settle();
      await app.answer(RECOVERY, NONE);
    });

    it('goes back to the request when the link no longer works', async () => {
      await openSignedOut();
      await choose();
      await app.refuse(RESET, 401, 'E_WRONG_LINK');
      expect(app.text()).toContain('Ce lien ne marche plus.');
      expect(() => app.field('Nouveau mot de passe')).toThrow();
      await app.click('Demander un autre lien');
      expect(address()).toBe('/mot-de-passe-oublie');
    });

    it('does not say that the link failed when it may have worked', async () => {
      await openSignedOut();
      await choose();
      await app.cut(RESET);
      await choose();
      await app.refuse(RESET, 401, 'E_WRONG_LINK');
      expect(app.text()).toContain('peut-être déjà changé');
    });

    it('needs a link, and takes the last one opened', async () => {
      await startSignedOut('/nouveau-mot-de-passe');
      expect(app.text()).toContain('Ouvrez de nouveau le lien');
      await openLink();
      await openLink('/nouveau-mot-de-passe#another');
      expect(address()).toBe('/nouveau-mot-de-passe');
      await choose();
      const sent = app.http.expectOne(RESET);
      expect(sent.request.body.token).toBe('another');
      sent.flush({ success: true, data: PAUL });
      await app.settle();
      await app.answer(RECOVERY, NONE);
    });

    it('works while somebody else is signed in', async () => {
      await signedIn();
      await openLink();
      expect(app.title()).toBe('Nouveau mot de passe');
    });

    it('says whose account it is before the choice', async () => {
      await startSignedOut(LINK);
      expect(() => app.field('Nouveau mot de passe')).toThrow();
      const sent = app.http.expectOne(CHECK);
      expect(sent.request.body).toEqual({ token: TOKEN });
      sent.flush({ success: true, data: { login: 'paul.martin' } });
      await app.settle();
      expect(app.text()).toContain('compte paul.martin');
      expect(app.field('Nouveau mot de passe')).toBeTruthy();
    });

    it('says at once that a link no longer works', async () => {
      await startSignedOut(LINK);
      await app.refuse(CHECK, 401, 'E_WRONG_LINK');
      expect(app.text()).toContain('Ce lien ne marche plus.');
      expect(() => app.field('Nouveau mot de passe')).toThrow();
      expect(app.button('Demander un autre lien')).toBeTruthy();
    });

    it('checks the link again after a cut', async () => {
      await startSignedOut(LINK);
      await app.cut(CHECK);
      expect(app.text()).toContain('Gadia ne répond pas');
      await app.click('Réessayer');
      await app.answer(CHECK, { login: 'paul.martin' });
      expect(app.field('Nouveau mot de passe')).toBeTruthy();
    });
  });

  describe('home', () => {
    const openHome = async (state: object) => {
      await app.answer(SESSION, PAUL);
      await go('/');
      await app.answer(RECOVERY, state);
    };

    it('shows an address added a few days ago', async () => {
      await openHome({ ...KEPT, usableFrom: FUTURE });
      expect(app.text()).toContain('paul@example.org');
      expect(app.text()).toContain('Si ce n’est pas vous');
    });

    it('says nothing of an address that is already usable', async () => {
      await openHome(KEPT);
      expect(app.text()).not.toContain('paul@example.org');
    });

    it('stays as it is without an answer', async () => {
      await app.answer(SESSION, PAUL);
      await go('/');
      await app.cut(RECOVERY);
      expect(app.text()).toContain('Vos accès');
      expect(app.text()).not.toContain('Gadia ne répond pas');
    });
  });

  describe('address of the account', () => {
    const open = async (state: object) => {
      await signedIn();
      await go('/compte');
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
      await app.answer(RECOVERY, state);
    };
    const refreshed = async (state: object) => {
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
      await app.answer(RECOVERY, state);
    };

    it('is not offered when no mail can leave', async () => {
      app.school.canSendMail = false;
      await app.answer(SESSION, PAUL);
      await go('/compte');
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
      expect(app.text()).not.toContain('Adresse de récupération');
    });

    it('is checked with a code, after the password', async () => {
      await open(NONE);
      await app.click('Enregistrer');
      expect(app.text()).toContain('Indiquez votre adresse e-mail.');
      app.type('Adresse e-mail', 'paul@example.org');
      await app.click('Enregistrer');
      await app.refuse(RECOVERY, 403, 'E_PROOF_REQUIRED', {
        needs: 'password',
      });
      app.type('Votre mot de passe', SENTENCE);
      await app.click('Confirmer');
      await app.answer(PROOF, null);
      const sent = app.http.expectOne(RECOVERY);
      expect(sent.request.method).toBe('POST');
      expect(sent.request.body).toEqual({ address: 'paul@example.org' });
      sent.flush({ success: true, data: null });
      await app.settle();
      await app.answer(RECOVERY, { ...NONE, pending: 'paul@example.org' });
      expect(app.text()).toContain('Un code est parti à paul@example.org');

      app.type(CODE, '000000');
      await app.settle();
      await app.refuse(CONFIRM, 422, 'E_WRONG_EMAIL_CODE');
      expect(app.text()).toContain('Ce code est incorrect ou a expiré.');
      app.type(CODE, '123456');
      await app.settle();
      const code = app.http.expectOne(CONFIRM);
      expect(code.request.body).toEqual({ code: '123456' });
      code.flush({ success: true, data: null });
      await app.settle();
      await refreshed({ ...KEPT, usableFrom: FUTURE });
      expect(app.text()).toContain('paul@example.org');
      expect(app.text()).toContain(
        `Utilisable à partir du ${formatMoment(FUTURE)}`,
      );
    });

    it('explains an address that cannot be one', async () => {
      await open(NONE);
      app.type('Adresse e-mail', 'paul');
      await app.click('Enregistrer');
      await app.refuse(RECOVERY, 422, 'VALIDATION_ERROR');
      expect(app.text()).toContain('Cette adresse e-mail est incorrecte.');
      expect(app.field('Adresse e-mail').value).toBe('paul');
    });

    it('can be changed or removed', async () => {
      await open(KEPT);
      expect(app.text()).not.toContain('Utilisable à partir');
      await app.click('Changer d’adresse');
      expect(app.field('Adresse e-mail').value).toBe('');
      app.element
        .querySelector<HTMLElement>(
          'gadia-recovery-email form button[type=button]',
        )!
        .click();
      await app.settle();
      expect(() => app.field('Adresse e-mail')).toThrow();
      await app.click('Retirer l’adresse');
      const [button] = [
        ...app.element.querySelectorAll<HTMLElement>('dialog[open] button'),
      ].filter((one) => one.textContent?.trim() === 'Retirer');
      button.click();
      await app.settle();
      const sent = app.http.expectOne(RECOVERY);
      expect(sent.request.method).toBe('DELETE');
      sent.flush({ success: true, data: null });
      await app.settle();
      await refreshed(NONE);
      expect(app.field('Adresse e-mail')).toBeTruthy();
    });

    it('sends another code, or takes another address', async () => {
      await open({ ...KEPT, pending: 'new@example.org' });
      expect(app.text()).toContain('paul@example.org');
      await app.click('Renvoyer un code');
      const sent = app.http.expectOne(RECOVERY);
      expect(sent.request.body).toEqual({ address: 'new@example.org' });
      sent.flush({ success: true, data: null });
      await app.settle();
      await app.answer(RECOVERY, { ...KEPT, pending: 'new@example.org' });
      expect(app.text()).toContain('Un autre code est parti');
      await app.click('Utiliser une autre adresse');
      expect(app.field('Adresse e-mail').value).toBe('new@example.org');
    });

    it('can be read again after a cut', async () => {
      await signedIn();
      await go('/compte');
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
      await app.cut(RECOVERY);
      expect(app.text()).toContain('Gadia ne répond pas');
      await app.click('Réessayer');
      await app.answer(RECOVERY, KEPT);
      expect(app.text()).toContain('paul@example.org');
    });
  });
});
