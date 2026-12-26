import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router } from '@angular/router';

import { PAUL, TestApp } from './testing';
import { today } from '@shared/dates';

const CLAIRE = {
  ...PAUL,
  login: 'claire.petit',
  firstName: 'Claire',
  roles: ['school_life'],
  actions: ['pupil.identity', 'pupil.guardians', 'family_account.manage'],
};
const RECORD = {
  firstName: 'Léa',
  lastName: 'Martin',
  usageName: null,
  birthDate: '2010-05-04',
  nationalNumber: null,
  birthPlace: null,
  staffNumber: null,
  contactEmail: null,
  phone: '01 02 03 04 05',
  postalAddress: null,
  isContactConfidential: false,
};
const FREE = { account: null, record: null, staffRecord: null, roles: null };
const LEA = {
  id: 'lea',
  firstName: 'Léa',
  lastName: 'Martin',
  roles: ['pupil'],
  account: { login: 'lea.martin', status: 'active' },
  record: RECORD,
  wards: [],
  blocked: FREE,
  hasSecondStep: false,
};
const HUGO = {
  ...LEA,
  id: 'hugo',
  firstName: 'Hugo',
  roles: ['guardian'],
  record: { ...RECORD, firstName: 'Hugo', birthDate: null, phone: '06' },
  wards: [{ id: 'lea', firstName: 'Léa', lastName: 'Martin', access: 'full' }],
};
const LINK = {
  id: 'hugo',
  firstName: 'Hugo',
  lastName: 'Martin',
  access: 'full',
  next: null as { access: string; from: string } | null,
  contactEmail: null,
  phone: '06',
  postalAddress: null,
  isContactHidden: false,
};
const PUPIL = {
  id: 'lea',
  firstName: 'Léa',
  lastName: 'Martin',
  groups: [{ id: 'g1', kind: 'class', name: '2de B' }],
  record: null,
  guardians: [LINK],
};
const ADDRESS = '/api/people/lea';
const FILE = '/api/pupils/lea';
const ACCOUNT = `${ADDRESS}/account`;

describe('Person', () => {
  let app: TestApp;
  const address = () => TestBed.inject(Location).path();
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const open = async (person: object = {}, pupil: object = {}) => {
    await app.answer('/api/auth/session', CLAIRE);
    await go('/personnes/lea');
    await reload(person, pupil);
  };
  const reload = async (person: object = {}, pupil: object = {}) => {
    await app.answer(ADDRESS, { ...LEA, ...person });
    await app.answer(FILE, { ...PUPIL, ...pupil });
  };
  const type = async (label: string, value: string) => {
    const field = app.field(label);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await app.settle();
  };
  const inWindow = async (name: string) => {
    const buttons = app.element.querySelectorAll<HTMLElement>(
      'dialog[open] button',
    );
    [...buttons].find((one) => one.textContent?.trim() === name)!.click();
    await app.settle();
  };
  const access = async (label: string) => {
    const radios = [
      ...app.element.querySelectorAll<HTMLElement>(
        'dialog[open] input[type="radio"]',
      ),
    ];
    radios
      .find((one) => one.closest('label')?.textContent?.includes(label))!
      .click();
    await app.settle();
  };
  const search = async (text: string, people: object[]) => {
    const [field] = app.element.querySelectorAll<HTMLInputElement>(
      'dialog[open] input[role="searchbox"]',
    );
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await found(text, people);
  };
  const found = async (text: string, people: object[]) => {
    await new Promise((resolve) => setTimeout(resolve, 280));
    const request = app.http.expectOne((one) => one.url === '/api/people');
    expect(request.request.params.get('search')).toBe(text);
    request.flush({ success: true, data: { total: people.length, people } });
    await app.settle();
  };

  beforeEach(() => (app = new TestApp()));
  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  describe('departure', () => {
    const YEAR = {
      id: 'now',
      name: '2020-2990',
      startsOn: '2020-09-01',
      endsOn: '2990-07-03',
      state: 'current',
    };
    const openManaged = async (pupil: object) => {
      await app.answer('/api/auth/session', {
        ...CLAIRE,
        actions: [...CLAIRE.actions, 'structure.view', 'pupil.enrol'],
      });
      await app.answer('/api/years', [YEAR]);
      await go('/personnes/lea');
      await reload({}, pupil);
    };
    const accept = async (url: string) => {
      const call = app.http.expectOne(url);
      call.flush({ success: true, data: null });
      await app.settle();
      return call.request.body;
    };

    it('says what follows, then ends the schooling', async () => {
      await openManaged({ departure: null });
      await app.click('Quitte l’établissement');
      expect(app.text()).toContain('Ses professeurs ne voient plus');
      expect(app.text()).toContain('jusqu’au 3 juillet 2990');
      app.http.expectNone('/api/departures');
      await inWindow('Enregistrer le départ');
      expect(await accept('/api/departures')).toEqual({
        pupilIds: ['lea'],
        lastDay: today(),
      });
      await reload({}, { departure: today() });
      expect(app.text()).toContain('Cet élève va quitter l’établissement.');
    });

    it('corrects the last day, or forgets a mistake', async () => {
      await openManaged({ departure: '2021-01-15', groups: [] });
      expect(app.text()).toContain('Cet élève a quitté l’établissement.');
      expect(app.text()).toContain('Le dernier jour est le 15 janvier 2021.');
      await app.click('Changer le dernier jour');
      expect(app.field('Dernier jour dans l’établissement').value).toBe(
        '2021-01-15',
      );
      await inWindow('Annuler');
      await app.click('Annuler le départ');
      expect(await accept('/api/departures/cancel')).toEqual({
        pupilIds: ['lea'],
      });
      await reload({}, { departure: null });
      expect(app.text()).toContain('Le départ est annulé.');
      expect(app.text()).not.toContain('a quitté');
    });

    it('is left to those who enrol pupils', async () => {
      await open({}, { departure: null });
      expect(app.text()).not.toContain('Quitte l’établissement');
    });
  });

  it('shows the classes, the guardians and what is planned', async () => {
    await open(
      {},
      {
        guardians: [
          { ...LINK, next: { access: 'follow', from: '2027-01-08' } },
        ],
      },
    );
    expect(app.title()).toBe('Léa Martin');
    expect(app.text()).toContain('2de B');
    expect(app.text()).toContain('Accès complet');
    expect(app.text()).toContain('À partir du 8 janvier 2027 : Suivi');
  });

  it('says why nothing can be changed', async () => {
    const code = 'E_RIGHT_MISSING';
    await open({
      record: null,
      hasSecondStep: null,
      blocked: { account: code, record: code, staffRecord: code, roles: code },
    });
    expect(app.text()).toContain('Vous n’avez pas ce droit.');
    for (const name of [
      'Créer un nouveau code',
      'Désactiver le compte',
      'Enregistrer',
      'Ajouter un responsable',
    ])
      expect(() => app.button(name)).toThrow();
  });

  it('opens another person without anything of the first', async () => {
    await open();
    await go('/personnes/hugo');
    expect(app.text()).not.toContain('01 02 03 04 05');
    expect(app.title()).toBe('Fiche');
    await app.answer('/api/people/hugo', HUGO);
    expect(app.title()).toBe('Hugo Martin');
    expect(app.field('Téléphone').value).toBe('06');
    expect(() => app.field('Date de naissance')).toThrow();
  });

  it('forgets the slow answer about the person before', async () => {
    await app.answer('/api/auth/session', CLAIRE);
    await go('/personnes/lea');
    const slow = app.http.expectOne(ADDRESS);
    await go('/personnes/hugo');
    expect(slow.cancelled).toBeTrue();
    await app.answer('/api/people/hugo', HUGO);
    expect(app.title()).toBe('Hugo Martin');
  });

  describe('account', () => {
    it('is disabled after a confirmation, then read again', async () => {
      await open();
      await app.click('Désactiver le compte');
      app.http.expectNone(`${ACCOUNT}/disable`);
      await inWindow('Désactiver');
      await app.answer(`${ACCOUNT}/disable`, null);
      await reload({ account: { login: 'lea.martin', status: 'disabled' } });
      expect(app.text()).toContain('Désactivé');
      expect(() => app.button('Créer un nouveau code')).toThrow();
      expect(app.button('Réactiver le compte')).toBeTruthy();
    });

    it('offers to remove a second step only when there is one', async () => {
      await open();
      expect(() => app.button('Retirer la double authentification')).toThrow();
      await go('/personnes');
      app.http.match(() => true);
      await go('/personnes/lea');
      await reload({ hasSecondStep: true });
      await app.click('Retirer la double authentification');
      await inWindow('Retirer');
      await app.refuse(`${ACCOUNT}/mfa`, 403, 'E_ACCOUNT_DISABLED');
      await reload({ hasSecondStep: true });
      expect(app.element.querySelector('.ae-banner')).toBeTruthy();
    });

    it('receives a new code on the page of the sheets', async () => {
      await open();
      await app.click('Créer un nouveau code');
      await inWindow('Créer le code');
      expect(address()).toBe('/personnes/codes');
      const { request } = app.http.expectOne('/api/accounts/codes');
      expect(request.body).toEqual({ personIds: ['lea'] });
    });
  });

  describe('record', () => {
    it('sends only what was changed, and empties with null', async () => {
      await open();
      await type('Téléphone', ' ');
      await type('Nom d’usage', ' Lecœur ');
      await app.click('Enregistrer');
      const change = app.http.expectOne(ADDRESS);
      expect(change.request.method).toBe('PATCH');
      expect(change.request.body).toEqual({ usageName: 'Lecœur', phone: null });
      change.flush({ success: true, data: null });
      await app.settle();
      await reload({
        lastName: 'Lecœur',
        record: { ...RECORD, usageName: 'Lecœur', phone: null },
      });
      app.page.ask.and.returnValue(false);
      await go('/compte');
      expect(app.page.ask).not.toHaveBeenCalled();
      app.http.match(() => true);
    });

    it('asks before it loses what was typed', async () => {
      await open();
      await type('Téléphone', '07');
      app.page.ask.and.returnValue(false);
      await go('/personnes/hugo');
      expect(app.title()).toBe('Léa Martin');
      expect(app.field('Téléphone').value).toBe('07');
      app.page.ask.and.returnValue(true);
      await go('/personnes/hugo');
      await app.answer('/api/people/hugo', HUGO);
      expect(app.field('Téléphone').value).toBe('06');
    });

    it('keeps what is typed when the person is read again', async () => {
      await open();
      await type('Téléphone', '07');
      await app.click('Désactiver le compte');
      await inWindow('Désactiver');
      await app.answer(`${ACCOUNT}/disable`, null);
      await reload({ record: { ...RECORD, contactEmail: 'a@b.fr' } });
      expect(app.field('Téléphone').value).toBe('07');
      expect(app.field('Adresse e-mail').value).toBe('a@b.fr');
    });

    it('refuses an empty name without asking the API', async () => {
      await open();
      await type('Nom de famille', ' ');
      await app.click('Enregistrer');
      expect(app.text()).toContain('Le prénom et le nom sont nécessaires.');
    });

    it('changes the national number and the birth place of a pupil', async () => {
      await open({ record: { ...RECORD, birthPlace: 'Lyon' } });
      expect(app.field('Lieu de naissance').value).toBe('Lyon');
      expect(app.text()).not.toContain('NUMEN');
      await type('INE', ' 123456789 ab ');
      await type('Lieu de naissance', '');
      await app.click('Enregistrer');
      const change = app.http.expectOne(ADDRESS);
      expect(change.request.body).toEqual({
        nationalNumber: '123456789AB',
        birthPlace: null,
      });
      const error = {
        status: 409,
        code: 'E_NATIONAL_NUMBER_TAKEN',
        message: 'Taken',
        fields: [],
      };
      change.flush(
        { success: false, error },
        { status: 409, statusText: 'Conflict' },
      );
      await app.settle();
      expect(app.text()).toContain('Un autre élève a déjà cet INE');
    });

    it('shows the staff number of a colleague to an administrator', async () => {
      const colleague = {
        roles: ['teacher'],
        record: { ...RECORD, staffNumber: '12A3456789BCD' },
        blocked: { ...FREE, record: 'E_STAFF_ACCOUNT' },
      };
      await app.answer('/api/auth/session', {
        ...CLAIRE,
        actions: [...CLAIRE.actions, 'staff.manage'],
      });
      await go('/personnes/lea');
      await app.answer(ADDRESS, { ...LEA, ...colleague });
      expect(app.field('NUMEN').value).toBe('12A3456789BCD');
      expect(app.text()).not.toContain('Lieu de naissance');
      await type('NUMEN', '99a 3456789bcd');
      await app.click('Enregistrer');
      const change = app.http.expectOne('/api/staff/people/lea');
      expect(change.request.body).toEqual({ staffNumber: '99A3456789BCD' });
      change.flush({ success: true, data: null });
      await app.settle();
      await app.answer(ADDRESS, { ...LEA, ...colleague });
    });

    it('uses the route of the staff when it is the only one', async () => {
      await open({
        blocked: { ...FREE, record: 'E_RIGHT_MISSING' },
      });
      await type('Téléphone', '07');
      await app.click('Enregistrer');
      const change = app.http.expectOne('/api/staff/people/lea');
      expect(change.request.body).toEqual({ phone: '07' });
      change.flush({ success: true, data: null });
      await app.settle();
      await reload();
    });
  });

  describe('guardians', () => {
    it('names both people before it removes an access', async () => {
      await open();
      await app.click('Changer l’accès de Hugo Martin');
      await access('Aucun accès');
      await inWindow('Enregistrer');
      app.http.expectNone(`${FILE}/guardians/hugo`);
      expect(app.text()).toContain('Hugo Martin ne verra plus rien de Léa');
      await inWindow('Retirer l’accès');
      const change = app.http.expectOne(`${FILE}/guardians/hugo`);
      expect(change.request.body).toEqual({ access: 'none', from: today() });
      change.flush({ success: true, data: null });
      await app.settle();
      await reload({}, { guardians: [{ ...LINK, access: 'none' }] });
      expect(app.element.querySelector('dialog[open]')).toBeNull();
    });

    it('adds somebody known, never one who is already there', async () => {
      await open();
      await app.click('Ajouter un responsable');
      await search('martin', [HUGO, LEA, { ...HUGO, id: 'zoe' }]);
      const people = app.element.querySelectorAll<HTMLElement>(
        '[aria-label="Personnes trouvées"] button',
      );
      expect(people.length).toBe(1);
      people[0].click();
      await app.settle();
      await access('Suivi');
      await inWindow('Enregistrer');
      const add = app.http.expectOne(`${FILE}/guardians`);
      expect(add.request.body).toEqual({
        personId: 'zoe',
        access: 'follow',
        from: today(),
      });
      add.flush({ success: true, data: { id: 'zoe' } });
      await app.settle();
      await reload();
    });

    it('shows who has the same name before it creates somebody', async () => {
      await open();
      await app.click('Ajouter un responsable');
      await access('Accès complet');
      await inWindow('Créer une nouvelle personne');
      await type('Prénom', 'Zoé');
      const names = [
        ...app.element.querySelectorAll<HTMLInputElement>(
          'dialog[open] input[formcontrolname="lastName"]',
        ),
      ];
      names[0].value = 'Aubert';
      names[0].dispatchEvent(new Event('input'));
      await inWindow('Enregistrer');
      app.http.expectNone(`${FILE}/guardians`);
      await found('Zoé Aubert', [{ ...HUGO, id: 'zoe' }]);
      await inWindow('Enregistrer');
      app.http.expectNone(`${FILE}/guardians`);
      const [other] = app.element.querySelectorAll<HTMLElement>(
        'dialog[open] input[type="checkbox"]',
      );
      other.click();
      await app.settle();
      await inWindow('Enregistrer');
      const add = app.http.expectOne(`${FILE}/guardians`);
      expect(add.request.body.person).toEqual({
        firstName: 'Zoé',
        lastName: 'Aubert',
        contactEmail: null,
        phone: null,
      });
      add.flush({ success: true, data: { id: 'zoe' } });
      await app.settle();
      await reload();
    });

    it('searches again when the name changes after the answer', async () => {
      await open();
      await app.click('Ajouter un responsable');
      await access('Accès complet');
      await inWindow('Créer une nouvelle personne');
      const write = async (name: string, value: string) => {
        const field = app.element.querySelector<HTMLInputElement>(
          `dialog[open] input[formcontrolname="${name}"]`,
        )!;
        field.value = value;
        field.dispatchEvent(new Event('input'));
        await app.settle();
      };
      await write('firstName', 'Zoé');
      await write('lastName', 'Aubert');
      await found('Zoé Aubert', []);
      await write('lastName', 'Martin');
      await inWindow('Enregistrer');
      app.http.expectNone(`${FILE}/guardians`);
      await found('Zoé Martin', [{ ...HUGO, id: 'zoe' }]);
      expect(app.text()).toContain('Ces personnes ont déjà un nom proche');
    });
  });
});
