import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const ENTER = '/api/auth/mfa/code';
const PROOF = '/api/auth/proof';
const MFA = '/api/account/mfa';
const CONFIRM = '/api/account/mfa/confirm';
const RENEW = '/api/account/mfa/backup-codes';
const DEVICES = '/api/account/sessions';
const EVENTS = '/api/account/events';

const CODE = 'Code à 6 chiffres';
const OFF = {
  isEnabled: false,
  isRequired: false,
  isOffered: true,
  backupCodes: 0,
};
const ON = { ...OFF, isEnabled: true, backupCodes: 10 };
const SECRET = {
  secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
  uri: 'otpauth://totp/Gadia:paul?secret=GEZDGNBVGY3TQOJQ&issuer=Gadia',
};
const BACKUP = ['7KQM2-XFH89', 'ABCDE-FGHJK'];

describe('second step', () => {
  let app: TestApp;

  const address = () => TestBed.inject(Location).path() || '/';
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const open = async (session: object, url: string) => {
    await app.answer(SESSION, session);
    await go(url);
  };

  beforeEach(() => (app = new TestApp()));

  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  describe('of the sign-in', () => {
    const start = () => open({ step: 'code' }, '/compte');

    it('comes after the password, then opens the page asked', async () => {
      await app.refuse(SESSION, 401, 'E_SIGNED_OUT');
      await go('/compte');
      app.type('Identifiant', 'paul.martin');
      app.type('Mot de passe', 'une phrase courte');
      await app.click('Se connecter');
      await app.answer('/api/auth/login', { step: 'code' });
      expect(address()).toBe('/verification?retour=%2Fcompte');
      expect(app.title()).toBe('Vérification');
      expect(app.text()).not.toContain('Paul');

      app.type(CODE, '123 456');
      await app.settle();
      const sent = app.http.expectOne(ENTER);
      expect(sent.request.body).toEqual({ code: '123456' });
      sent.flush({ success: true, data: PAUL });
      await app.settle();
      expect(address()).toBe('/compte');
      for (const url of [MFA, DEVICES]) app.http.expectOne(url);
      app.http.expectOne(EVENTS);
    });

    it('empties a refused code, and keeps it after a cut', async () => {
      await start();
      app.type(CODE, '111111');
      await app.settle();
      await app.refuse(ENTER, 401, 'E_WRONG_SECOND_STEP');
      expect(app.text()).toContain('Ce code est incorrect ou a déjà servi.');
      expect(app.field(CODE).value).toBe('');
      expect(document.activeElement).toBe(app.field(CODE));

      app.type(CODE, '222222');
      await app.settle();
      await app.cut(ENTER);
      expect(app.text()).toContain('Gadia ne répond pas.');
      expect(app.field(CODE).value).toBe('222222');
      expect(app.field(CODE).selectionStart).toBe(0);
      expect(app.field(CODE).selectionEnd).toBe(6);
      await app.click('Vérifier');
      await app.refuse(ENTER, 429, 'E_TOO_MANY_ATTEMPTS', { wait: 120 });
      expect(app.text()).toContain('Réessayez dans 2 minutes.');
    });

    it('accepts a backup code, sent by the button only', async () => {
      await start();
      await app.click('Utiliser un code de secours');
      app.type('Code de secours', '7kqm2-xfh89');
      await app.settle();
      app.http.expectNone(ENTER);
      await app.click('Vérifier');
      const sent = app.http.expectOne(ENTER);
      expect(sent.request.body).toEqual({ code: '7kqm2xfh89' });
      sent.flush(
        { success: false, error: { code: 'E_WRONG_SECOND_STEP' } },
        { status: 401, statusText: 'Refused' },
      );
      await app.settle();
      expect(app.text()).toContain('utilisez-en un autre');
    });

    it('empties the boxes at once when the kind of code changes', async () => {
      await start();
      app.type(CODE, '1234');
      await app.settle();
      const field = app.field(CODE);
      app.button('Utiliser un code de secours').click();
      field.setRangeText(
        '7',
        field.selectionStart!,
        field.selectionEnd!,
        'end',
      );
      field.dispatchEvent(new Event('input'));
      await app.settle();
      expect(app.field('Code de secours').value).toBe('7');
    });

    it('goes back to the sign-in by closing the session', async () => {
      await start();
      await app.click('Revenir à la connexion');
      await app.answer('/api/auth/logout', null);
      expect(app.page.open).toHaveBeenCalledOnceWith('/connexion');
    });

    it('keeps the page asked when the wait was too long', async () => {
      await start();
      app.type(CODE, '111111');
      await app.settle();
      await app.refuse(ENTER, 401, 'E_SIGNED_OUT');
      expect(app.page.open).toHaveBeenCalledOnceWith(
        '/connexion?retour=%2Fcompte&expire=oui',
      );
    });

    it('closes the other pages', async () => {
      await start();
      for (const url of ['/', '/connexion', '/double-authentification']) {
        await go(url);
        expect(address()).toMatch(/^\/verification/);
      }
    });
  });

  describe('when it is set up', () => {
    const scan = async () => {
      await app.answer(MFA, OFF);
      await app.click('J’ai une application, commencer');
      await app.answer(MFA, SECRET);
    };

    it('opens Gadia to a role that needs it', async () => {
      await open({ step: 'setup', firstName: 'Paul' }, '/compte');
      expect(address()).toBe('/double-authentification?retour=%2Fcompte');
      await scan();
      expect(app.text()).toContain('scannez ce QR code');
      expect(app.text()).toContain('GEZD GNBV GY3T QOJQ');
      expect(app.element.querySelector('gadia-qr-code path')).not.toBeNull();
      expect(document.activeElement).toBe(app.element.querySelector('h1'));

      app.type(CODE, '123456');
      await app.settle();
      await app.answer(CONFIRM, { backupCodes: BACKUP });
      expect(app.text()).toContain('7KQM2-XFH89');
      expect(app.text()).not.toContain('GEZD');
      app.page.copy.and.resolveTo(true);
      await app.click('Copier les codes');
      expect(app.page.copy).toHaveBeenCalledOnceWith(BACKUP.join('\n'));
      expect(
        (app.button('Continuer') as HTMLButtonElement).disabled,
      ).toBeTrue();
      app.field('Je les ai gardés').click();
      await app.settle();
      await app.click('Continuer');
      await app.answer(SESSION, PAUL);
      expect(address()).toBe('/compte');
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
    });

    it('says that a lost answer may have worked', async () => {
      await open(PAUL, '/double-authentification');
      await scan();
      app.type(CODE, '123456');
      await app.settle();
      await app.cut(CONFIRM);
      await app.click('Activer');
      await app.refuse(CONFIRM, 401, 'E_WRONG_SECOND_STEP');
      expect(app.text()).toContain('peut-être déjà activée');
    });

    it('does not let the codes be lost', async () => {
      await open(PAUL, '/compte');
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
      await go('/double-authentification');
      await scan();
      app.type(CODE, '123456');
      await app.settle();
      await go('/compte');
      expect(address()).toBe('/double-authentification');
      await app.answer(CONFIRM, { backupCodes: BACKUP });
      await go('/compte');
      expect(address()).toBe('/double-authentification');
      expect(app.text()).toContain('Gardez d’abord vos codes de secours');
      const [isNeeded] = app.page.confirmLeaving.calls.mostRecent().args;
      expect(isNeeded()).toBeTrue();
    });

    it('has nothing to do twice', async () => {
      await open(PAUL, '/double-authentification');
      await app.answer(MFA, ON);
      expect(address()).toBe('/compte');
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
    });
  });

  describe('of the account', () => {
    const start = async (state: object) => {
      await open(PAUL, '/compte');
      await app.answer(MFA, state);
      await app.answer(DEVICES, []);
      await app.answer(EVENTS, { events: [], next: null });
    };

    it('is not shown to a pupil, even while it is being read', async () => {
      await app.answer(SESSION, { ...PAUL, roles: ['pupil'] });
      await go('/compte');
      expect(app.text()).not.toContain('Double authentification');
      for (const url of [DEVICES, EVENTS]) app.http.expectOne(url);
      await app.cut(MFA);
      expect(app.text()).not.toContain('Double authentification');
    });

    it('is not shown when it is not offered', async () => {
      await start({ ...OFF, isOffered: false });
      expect(app.text()).not.toContain('Double authentification');
    });

    it('cannot be removed when the role needs it', async () => {
      await start({ ...ON, isRequired: true, backupCodes: 2 });
      expect(app.text()).toContain('seulement 2 codes de secours');
      expect(() => app.button('Retirer')).toThrow();
    });

    it('asks who the person is, then makes the change', async () => {
      await start(ON);
      await app.click('Retirer');
      await app.click('Retirer la double authentification');
      await app.refuse(MFA, 403, 'E_PROOF_REQUIRED', { needs: 'code' });
      expect(app.text()).toContain('Confirmez que c’est vous');
      app.type(CODE, '000000');
      await app.click('Confirmer');
      await app.refuse(PROOF, 401, 'E_WRONG_SECOND_STEP');
      app.type(CODE, '123456');
      await app.click('Confirmer');
      await app.answer(PROOF, null);
      expect(app.text()).not.toContain('Cette action est protégée');
      const again = app.http.expectOne(MFA);
      expect(again.request.method).toBe('DELETE');
      again.flush({ success: true, data: null });
      await app.settle();
      expect(app.text()).toContain('Double authentification retirée');
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
    });

    it('asks for the password when there is no code yet', async () => {
      await start(OFF);
      await app.click('Activer la double authentification');
      await app.answer(MFA, OFF);
      await app.click('J’ai une application, commencer');
      await app.refuse(MFA, 403, 'E_PROOF_REQUIRED', { needs: 'password' });
      app.type('Votre mot de passe', 'une phrase courte');
      await app.click('Confirmer');
      const sent = app.http.expectOne(PROOF);
      expect(sent.request.body).toEqual({ password: 'une phrase courte' });
      sent.flush({ success: true, data: null });
      await app.settle();
      await app.answer(MFA, SECRET);
      expect(app.title()).toBe('Ajouter Gadia à l’application');
    });

    it('changes nothing when the person gives up', async () => {
      await start(ON);
      await app.click('Nouveaux codes de secours');
      await app.click('Créer les codes');
      await app.refuse(RENEW, 403, 'E_PROOF_REQUIRED', { needs: 'code' });
      app.element
        .querySelector<HTMLElement>('gadia-proof-dialog .ae-btn[type=button]')
        ?.click();
      await app.settle();
      app.http.expectNone(PROOF);
      app.http.expectNone(RENEW);
      expect(app.text()).not.toContain('Cette action est protégée');
      await app.click('Nouveaux codes de secours');
      await app.click('Créer les codes');
      await app.answer(RENEW, { backupCodes: BACKUP });
      expect(app.text()).toContain('ABCDE-FGHJK');
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
    });

    it('keeps the new codes on the screen until they are kept', async () => {
      await start(ON);
      await app.click('Nouveaux codes de secours');
      await app.click('Créer les codes');
      await app.answer(RENEW, { backupCodes: BACKUP });
      for (const url of [MFA, DEVICES, EVENTS]) app.http.expectOne(url);
      const dialog = app.element.querySelector('dialog[open]')!;
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
      expect(dialog.querySelector('[aria-label=Fermer]')).toBeNull();
      await go('/');
      expect(address()).toBe('/compte');
      await app.click('Je les ai gardés');
      await go('/');
      expect(address()).toBe('/');
    });

    it('forgets the change when the page is left', async () => {
      await start(ON);
      await app.click('Nouveaux codes de secours');
      await app.click('Créer les codes');
      await app.refuse(RENEW, 403, 'E_PROOF_REQUIRED', { needs: 'code' });
      await go('/');
      expect(address()).toBe('/');
      expect(app.text()).not.toContain('Cette action est protégée');
    });

    it('reads the state again when an answer is lost', async () => {
      await start(ON);
      await app.click('Nouveaux codes de secours');
      await app.click('Créer les codes');
      await app.cut(RENEW);
      expect(app.text()).toContain(
        'Vos anciens codes ne marchent peut-être plus',
      );
      await app.answer(MFA, ON);
      await app.click('Retirer');
      await app.click('Retirer la double authentification');
      await app.refuse(MFA, 409, 'E_MFA_MISSING');
      expect(app.text()).toContain('était déjà retirée');
      await app.answer(MFA, OFF);
    });

    it('is asked again when a role needs it meanwhile', async () => {
      await open(PAUL, '/compte');
      for (const url of [DEVICES, EVENTS]) app.http.expectOne(url);
      await app.refuse(MFA, 403, 'E_MFA_REQUIRED');
      expect(app.page.reload).toHaveBeenCalledTimes(1);
      expect(app.page.open).not.toHaveBeenCalled();
      expect(app.text().trim()).toBe('');
    });
  });
});
