import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const RIGHTS = '/api/settings/rights';
const KEY = 'teacher.pupil.guardians';
const JADE = {
  ...PAUL,
  firstName: 'Jade',
  roles: ['management'],
  actions: ['school.update'],
};
const KARIM = { ...JADE, actions: ['school.update', 'rights.adjust'] };

describe('Settings', () => {
  let app: TestApp;
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const open = async (account: object = JADE) => {
    app.school = {
      name: 'Lycée Jules-Ferry',
      logo: '/api/school/logo/1',
      canSendMail: false,
    };
    await app.answer(SESSION, account);
    await go('/reglages');
  };
  const pick = async (file: File) => {
    const input =
      app.element.querySelector<HTMLInputElement>('input[type="file"]')!;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await app.settle();
  };
  const preview = () =>
    app.element
      .querySelector('gadia-school-form .ae-school__mark img')
      ?.getAttribute('src');
  const png = new File(['image'], 'logo.png', { type: 'image/png' });

  beforeEach(() => (app = new TestApp()));
  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  it('is refused to a family', async () => {
    await app.answer(SESSION, PAUL);
    await go('/reglages');
    expect(app.title()).toBe('Accès refusé');
  });

  it('changes the name, everywhere on the page', async () => {
    await open();
    expect(app.field('Nom').value).toBe('Lycée Jules-Ferry');
    app.type('Nom', '  ');
    await app.settle();
    await app.click('Enregistrer le nom');
    expect(app.text()).toContain('Écrivez le nom de l’établissement.');
    app.type('Nom', ' Lycée Simone-Veil ');
    await app.settle();
    await app.click('Enregistrer le nom');
    app.school = { ...app.school, name: 'Lycée Simone-Veil' };
    const sent = app.http.expectOne(
      ({ url, method }) => url === '/api/school' && method === 'PUT',
    );
    expect(sent.request.body).toEqual({ name: 'Lycée Simone-Veil' });
    sent.flush({ success: true, data: null });
    await app.settle();
    const menu = app.element.querySelector('.gadia-column .ae-school');
    expect(menu?.textContent).toContain('Lycée Simone-Veil');
    expect(app.field('Nom').value).toBe('Lycée Simone-Veil');
  });

  it('shows a logo before it is sent', async () => {
    await open();
    await pick(png);
    expect(preview()).toMatch(/^data:image\/png;base64,/);
    await app.click('Annuler');
    expect(preview()).toBe('/api/school/logo/1');
    await pick(png);
    await app.click('Enregistrer le logo');
    app.school = { ...app.school, logo: '/api/school/logo/2' };
    const sent = app.http.expectOne('/api/school/logo');
    expect(sent.request.method).toBe('PUT');
    expect((sent.request.body as FormData).get('logo')).toEqual(png);
    sent.flush({ success: true, data: null });
    await app.settle();
    expect(preview()).toBe('/api/school/logo/2');
  });

  it('refuses a file that is too heavy or is not an image', async () => {
    await open();
    await pick(
      new File([new Uint8Array(1024 * 1024 + 1)], 'big.png', {
        type: 'image/png',
      }),
    );
    expect(app.text()).toContain('trop lourde');
    await pick(new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }));
    expect(app.text()).toContain('Choisissez une image PNG, JPEG ou WebP.');
    expect(preview()).toBe('/api/school/logo/1');
  });

  it('asks for a proof before a change, or changes nothing', async () => {
    await open();
    app.type('Nom', 'Autre');
    await app.settle();
    await app.click('Enregistrer le nom');
    const sent = app.http.expectOne(({ method }) => method === 'PUT');
    const error = { status: 403, code: 'E_PROOF_REQUIRED', needs: 'password' };
    sent.flush(
      { success: false, error },
      { status: 403, statusText: 'Refused' },
    );
    await app.settle();
    app.element
      .querySelector<HTMLElement>('gadia-proof-dialog .ae-btn[type=button]')!
      .click();
    await app.settle();
    expect(app.text()).not.toContain('Nom enregistré.');
    await app.click('Enregistrer le nom');
    app.http
      .expectOne(({ method }) => method === 'PUT')
      .flush({ success: true, data: null });
    await app.settle();
    expect(app.text()).toContain('Nom enregistré.');
  });

  it('explains why the API refuses an image', async () => {
    await open();
    await pick(png);
    await app.click('Enregistrer le logo');
    await app.refuse('/api/school/logo', 422, 'E_IMAGE_KIND');
    expect(app.text()).toContain('n’est pas une image');
    expect(preview()).toMatch(/^data:/);
  });

  it('removes the logo after a confirmation', async () => {
    await open();
    await app.click('Retirer le logo');
    app.http.expectNone('/api/school/logo');
    await app.click('Retirer');
    app.school = { ...app.school, logo: null };
    const sent = app.http.expectOne('/api/school/logo');
    expect(sent.request.method).toBe('DELETE');
    sent.flush({ success: true, data: null });
    await app.settle();
    expect(preview()).toBeUndefined();
    expect(() => app.button('Retirer le logo')).toThrow();
  });

  it('asks before leaving what is not saved', async () => {
    app.page.ask.and.returnValue(false);
    await open();
    await pick(png);
    await go('/compte');
    expect(app.title()).toBe('Réglages');
    await app.click('Annuler');
    app.type('Nom', 'Autre');
    await app.settle();
    await go('/compte');
    expect(app.title()).toBe('Réglages');
    expect(app.page.ask).toHaveBeenCalledTimes(2);
  });

  describe('rights', () => {
    const toggle = async () => {
      app.element.querySelector<HTMLElement>('input[role="switch"]')!.click();
      await app.settle();
    };
    const isOn = () =>
      app.element.querySelector<HTMLInputElement>('input[role="switch"]')!
        .checked;

    it('are only for those who can adjust them', async () => {
      await open();
      app.http.expectNone(RIGHTS);
      expect(app.element.querySelector('input[role="switch"]')).toBeNull();
    });

    it('apply at once', async () => {
      await open(KARIM);
      await app.answer(RIGHTS, [{ key: KEY, isEnabled: false }]);
      expect(isOn()).toBeFalse();
      await toggle();
      const sent = app.http.expectOne(`${RIGHTS}/${KEY}`);
      expect(sent.request.body).toEqual({ isEnabled: true });
      sent.flush({ success: true, data: null });
      await app.settle();
      expect(isOn()).toBeTrue();
      expect(app.text()).toContain('Réglage enregistré.');
    });

    it('go back when the change is refused', async () => {
      await open(KARIM);
      await app.answer(RIGHTS, [{ key: KEY, isEnabled: true }]);
      await toggle();
      expect(isOn()).toBeFalse();
      await app.refuse(`${RIGHTS}/${KEY}`, 429, 'E_TOO_MANY_REQUESTS');
      expect(isOn()).toBeTrue();
    });

    it('are read again when nobody knows what happened', async () => {
      await open(KARIM);
      await app.answer(RIGHTS, [{ key: KEY, isEnabled: false }]);
      await toggle();
      await app.cut(`${RIGHTS}/${KEY}`);
      expect(app.element.querySelector('input[role="switch"]')).toBeNull();
      expect(app.text()).toContain('Gadia ne répond pas');
      await app.answer(RIGHTS, [{ key: KEY, isEnabled: true }]);
      expect(isOn()).toBeTrue();
      expect(app.text()).not.toContain('Gadia ne répond pas');
    });

    it('go back when the proof is given up', async () => {
      await open(KARIM);
      await app.answer(RIGHTS, [{ key: KEY, isEnabled: true }]);
      await toggle();
      await app.refuse(`${RIGHTS}/${KEY}`, 403, 'E_PROOF_REQUIRED', {
        needs: 'password',
      });
      app.element
        .querySelector<HTMLElement>('gadia-proof-dialog .ae-btn[type=button]')!
        .click();
      await app.settle();
      expect(isOn()).toBeTrue();
      expect(app.text()).not.toContain('Réglage enregistré.');
    });
  });
});
