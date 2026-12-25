import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router } from '@angular/router';

import { today } from '@shared/dates';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const STAFF = '/api/staff';
const KARIM = {
  ...PAUL,
  login: 'karim.picard',
  firstName: 'Karim',
  lastName: 'Picard',
  roles: ['admin'],
  actions: ['family_account.manage', 'staff.manage', 'log.read'],
  canLend: true,
};
const LEVELS = [
  { id: 'l1', name: 'Seconde' },
  { id: 'l2', name: 'Première' },
];
const FUTURE = '2999-09-01';
const held = (id: string, more: object = {}) => ({
  id,
  role: 'admin',
  startsOn: '2020-09-01',
  endsOn: null as string | null,
  levels: [] as object[],
  person: {
    id: `p-${id}`,
    firstName: 'Karim',
    lastName: `Nom${id}`,
    status: 'active' as string | null,
  },
  ...more,
});

describe('Staff', () => {
  let app: TestApp;
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const open = async (roles: object[] = [held('1'), held('2')]) => {
    await app.answer(SESSION, KARIM);
    await app.answer('/api/staff/alerts', []);
    await go('/personnel');
    await app.answer('/api/levels', LEVELS);
    await app.answer(STAFF, roles);
  };
  const inWindow = async (name: string) => {
    const buttons = app.element.querySelectorAll<HTMLElement>(
      'dialog[open] button',
    );
    [...buttons].find((one) => one.textContent?.trim() === name)!.click();
    await app.settle();
  };
  const tick = async (label: string) => {
    app.field(label).click();
    await app.settle();
  };
  const pick = async () => {
    const field = app.element.querySelector<HTMLInputElement>(
      'dialog[open] input[role="searchbox"]',
    )!;
    field.value = 'zoe';
    field.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    app.http
      .expectOne(({ url }) => url === '/api/people')
      .flush({
        success: true,
        data: {
          total: 1,
          people: [
            {
              id: 'zoe',
              firstName: 'Zoé',
              lastName: 'Aubert',
              roles: [],
              account: null,
            },
          ],
        },
      });
    await app.settle();
    const found = app.element.querySelector<HTMLElement>(
      'dialog[open] ul[aria-label="Personnes trouvées"] button',
    )!;
    found.click();
    await app.settle();
  };

  beforeEach(() => (app = new TestApp()));
  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  it('is hidden from a family, and refuses its address', async () => {
    await app.answer(SESSION, PAUL);
    expect(() => app.button('Personnel')).toThrow();
    await go('/personnel');
    expect(app.title()).toBe('Accès refusé');
  });

  it('gives no role before the levels are known', async () => {
    await app.answer(SESSION, KARIM);
    await app.answer('/api/staff/alerts', []);
    await go('/personnel');
    await app.cut('/api/levels');
    app.http.match(STAFF);
    expect(app.text()).toContain('Gadia ne répond pas');
    expect(() => app.button('Donner un rôle')).toThrow();
    await app.click('Réessayer');
    await app.answer('/api/levels', LEVELS);
    await app.answer(STAFF, [held('1'), held('2')]);
    expect(app.text()).not.toContain('Gadia ne répond pas');
    expect(app.button('Donner un rôle')).toBeTruthy();
  });

  it('shows the roles, the levels, the dates and the accounts', async () => {
    await open([
      held('1'),
      held('2', {
        role: 'school_life',
        levels: LEVELS,
        startsOn: FUTURE,
        endsOn: '2999-09-08',
        person: { ...held('2').person, status: null },
      }),
    ]);
    expect(app.text()).toContain('Tout l’établissement');
    expect(app.text()).toContain('Seconde, Première');
    expect(app.text()).toContain('Vie scolaire');
    expect(app.text()).toMatch(/Du 1.* septembre 2999 au 8 septembre 2999/);
  });

  describe('second administrator', () => {
    const NOTICE = 'Nommez un second administrateur';
    const cases: [string, object][] = [
      ['has not begun', { startsOn: FUTURE }],
      ['has a last day', { endsOn: FUTURE }],
      [
        'cannot sign in',
        { person: { ...held('2').person, status: 'pending' } },
      ],
      ['is the same person', { person: held('1').person }],
      ['has another role', { role: 'management' }],
    ];
    for (const [name, more] of cases)
      it(`is asked for when the other one ${name}`, async () => {
        await open([held('1'), held('2', more)]);
        expect(app.text()).toContain(NOTICE);
      });

    it('is not asked for when there are two', async () => {
      await open();
      expect(app.text()).not.toContain(NOTICE);
    });
  });

  describe('giving a role', () => {
    it('says what is missing and sends nothing', async () => {
      await open();
      await app.click('Donner un rôle');
      await inWindow('Donner le rôle');
      expect(app.text()).toContain('Choisissez une personne');
      await pick();
      await inWindow('Donner le rôle');
      expect(app.text()).toContain('Choisissez un rôle.');
      await tick('Direction');
      app.type('Dernier jour', '2020-01-01');
      await inWindow('Donner le rôle');
      expect(app.text()).toContain('Le dernier jour est avant le premier.');
    });

    it('sends the levels, then points to the code of the person', async () => {
      await open();
      await app.click('Donner un rôle');
      await pick();
      await tick('Vie scolaire');
      await tick('Seconde');
      await tick('Première');
      await tick('Seconde');
      await inWindow('Donner le rôle');
      const sent = app.http.expectOne(STAFF);
      expect(sent.request.method).toBe('POST');
      expect(sent.request.body).toEqual({
        personId: 'zoe',
        role: 'school_life',
        levelIds: ['l2'],
        from: today(),
        until: null,
      });
      sent.flush({ success: true, data: { id: '3', personId: 'zoe' } });
      await app.settle();
      await app.answer(SESSION, KARIM);
      const person = {
        id: 'zoe',
        firstName: 'Zoé',
        lastName: 'Aubert',
        status: 'pending',
      };
      await app.answer(STAFF, [held('1'), held('2'), held('3', { person })]);
      expect(app.element.querySelector('dialog[open]')).toBeNull();
      expect(app.text()).toContain(
        'Zoé Aubert ne peut pas encore se connecter',
      );
      expect(app.button('Ouvrir sa fiche').getAttribute('href')).toBe(
        '/personnes/zoe',
      );
    });

    it('forgets the levels when the role becomes another one', async () => {
      await open();
      await app.click('Donner un rôle');
      await pick();
      await tick('Vie scolaire');
      await tick('Seconde');
      await tick('Direction');
      await inWindow('Donner le rôle');
      const sent = app.http.expectOne(STAFF);
      expect(sent.request.body.levelIds).toEqual([]);
      sent.flush(
        {
          success: false,
          error: { status: 409, code: 'E_LINK_OVERLAP', message: '' },
        },
        { status: 409, statusText: 'Refused' },
      );
      await app.settle();
      expect(app.text()).toContain('Cette personne a déjà ce rôle');
      expect(app.field('Direction').checked).toBeTrue();
    });
  });

  describe('ending a role', () => {
    const END = '/api/staff/2/end';
    const ask = () =>
      app.click('Terminer le rôle Administrateur de Karim Nom2');

    it('ends it at once', async () => {
      await open();
      await ask();
      expect(app.text()).toContain('codes d’activation');
      await inWindow('Terminer le rôle');
      const sent = app.http.expectOne(END);
      expect(sent.request.body).toEqual({ on: null });
      sent.flush({ success: true, data: null });
      await app.settle();
      await app.answer(SESSION, KARIM);
      await app.answer(STAFF, [held('1')]);
      expect(app.text()).not.toContain('Nom2');
    });

    it('ends it after a chosen day', async () => {
      await open();
      await ask();
      await tick('Après un jour choisi');
      await inWindow('Terminer le rôle');
      expect(app.text()).toContain('Choisissez le dernier jour.');
      app.type('Dernier jour', FUTURE);
      await inWindow('Terminer le rôle');
      const sent = app.http.expectOne(END);
      expect(sent.request.body).toEqual({ on: FUTURE });
      sent.flush({ success: true, data: null });
      await app.settle();
      await app.answer(SESSION, KARIM);
      await app.answer(STAFF, [held('1'), held('2', { endsOn: FUTURE })]);
    });

    it('only cancels a role that has not begun', async () => {
      await open([held('1'), held('2', { startsOn: FUTURE })]);
      await ask();
      expect(app.text()).toContain('Ce rôle n’a pas commencé');
      expect(() => app.field('Après un jour choisi')).toThrow();
      await inWindow('Revenir');
      expect(app.element.querySelector('dialog[open]')).toBeNull();
      await ask();
      await inWindow('Annuler le rôle');
      const sent = app.http.expectOne(END);
      expect(sent.request.body).toEqual({ on: null });
      sent.flush({ success: true, data: null });
      await app.settle();
      await app.answer(SESSION, KARIM);
      await app.answer(STAFF, [held('1')]);
    });

    it('explains why the last administrator stays', async () => {
      await open();
      await ask();
      await inWindow('Terminer le rôle');
      await app.refuse(END, 409, 'E_LAST_ADMIN');
      const notice = app.element.querySelector('dialog[open] .ae-banner');
      expect(notice?.textContent).toContain('administrateur');
    });

    it('leaves the page when the role was one’s own', async () => {
      await open();
      await ask();
      await inWindow('Terminer le rôle');
      await app.answer(END, null);
      await app.answer(SESSION, { ...KARIM, roles: ['teacher'], actions: [] });
      expect(TestBed.inject(Location).path()).toBe('');
      expect(() => app.button('Personnel')).toThrow();
    });
  });

  describe('alerts on the home', () => {
    it('names who gave a role, and to whom', async () => {
      await app.answer(SESSION, KARIM);
      await app.answer('/api/staff/alerts', [
        {
          id: 'a1',
          role: 'management',
          createdAt: '2026-12-20T09:00:00.000Z',
          person: { id: 'k', firstName: 'Karim', lastName: 'Picard' },
          actor: { id: 'k', firstName: 'Karim', lastName: 'Picard' },
        },
        {
          id: 'a3',
          role: 'management',
          createdAt: '2026-12-20T09:00:00.000Z',
          person: { id: 'z', firstName: 'Anne', lastName: 'Morel' },
          actor: { id: 'k', firstName: 'Karim', lastName: 'Picard' },
        },
        {
          id: 'a2',
          role: 'admin',
          createdAt: '2026-12-20T09:00:00.000Z',
          person: { id: 'x', firstName: null, lastName: null },
          actor: null,
          byServer: false,
        },
        {
          id: 'a4',
          role: 'admin',
          createdAt: '2026-12-20T09:00:00.000Z',
          person: { id: 'y', firstName: 'Zoé', lastName: 'Petit' },
          actor: null,
          byServer: true,
        },
      ]);
      expect(app.text()).toContain(
        'Zoé Petit : rôle Administrateur, donné depuis le serveur, le ',
      );
      expect(app.text()).toContain(
        'Karim Picard : rôle Direction, pris pour soi-même, le ',
      );
      expect(app.text()).toContain(
        'Anne Morel : rôle Direction, donné par Karim Picard, le ',
      );
      expect(app.text()).toContain('supprimée : rôle Administrateur');
    });

    it('are not asked for without the right to read the log', async () => {
      await app.answer(SESSION, { ...KARIM, actions: ['staff.manage'] });
      app.http.expectNone('/api/staff/alerts');
      expect(app.text()).toContain('Bonjour');
    });
  });
});
