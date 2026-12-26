import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { PAUL, TestApp } from './testing';

const JADE = {
  ...PAUL,
  login: 'jade.brun',
  firstName: 'Jade',
  roles: ['management'],
  actions: [
    'structure.view',
    'pupil.identity',
    'pupil.enrol',
    'family_account.manage',
    'person.update',
  ],
};
const YEAR = {
  id: 'y1',
  name: '2026-2027',
  startsOn: '2026-09-01',
  endsOn: '2027-08-31',
  state: 'current',
};
const CLASS = {
  id: 'c1',
  kind: 'class',
  name: '2de A',
  level: null,
  pupils: 30,
};
const URL = '/api/groups/c1/new-pupils';
const ZOE = {
  id: 'p1',
  firstName: 'Zoé',
  lastName: 'Quillivic',
  birthDate: '2011-04-12',
  className: '2de B',
  leftOn: null as string | null,
  hasSameNumber: false,
};

describe('Adding a person', () => {
  let app: TestApp;
  const address = () => TestBed.inject(Location).path();
  const people = async () => {
    app.http
      .match((one) => one.url === '/api/people')
      .forEach((one) =>
        one.flush({ success: true, data: { total: 0, people: [] } }),
      );
    await app.settle();
  };
  const open = async (account: object = JADE) => {
    await app.answer('/api/auth/session', account);
    await TestBed.inject(Router).navigateByUrl('/personnes');
    await app.settle();
    app.http
      .match('/api/years')
      .forEach((one) => one.flush({ success: true, data: [YEAR] }));
    await app.answer('/api/groups', []);
    await people();
  };
  const choose = async (label: string) => {
    app.field(label).click();
    await app.settle();
  };
  const openPupil = async () => {
    await open();
    await app.click('Ajouter une personne');
    await choose('Élève');
    await app.answer('/api/years/y1/groups', { groups: [CLASS] });
  };
  const fill = async () => {
    app.type('Prénom', ' Zoé ');
    app.type('Nom de famille', 'Quillivic');
    app.type('Date de naissance', '2011-04-12');
    app.type('INE', '1234567890 a');
    app.type('Premier jour', '2026-10-01');
    const select = app.field('Classe') as unknown as HTMLSelectElement;
    select.value = 'c1';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await app.settle();
  };

  beforeEach(() => (app = new TestApp()));
  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  it('creates a pupil in a class, then opens their record', async () => {
    await openPupil();
    await fill();
    await app.click('Ajouter l’élève');
    const request = app.http.expectOne(URL);
    expect(request.request.body).toEqual({
      person: {
        firstName: 'Zoé',
        lastName: 'Quillivic',
        birthDate: '2011-04-12',
        nationalNumber: '1234567890A',
        birthPlace: null,
      },
      from: '2026-10-01',
      notThese: [],
    });
    request.flush({ success: true, data: { id: 'p9', namesakes: [] } });
    await app.settle();
    expect(address()).toBe('/personnes/p9');
    app.http.match(() => true);
  });

  it('says what is missing', async () => {
    await openPupil();
    await app.click('Ajouter l’élève');
    expect(app.text()).toContain('Écrivez le prénom et le nom de famille.');
    app.type('Prénom', 'Zoé');
    app.type('Nom de famille', 'Quillivic');
    await app.click('Ajouter l’élève');
    expect(app.text()).toContain('Indiquez la date de naissance.');
    app.type('Date de naissance', '2011-04-12');
    app.type('INE', '12');
    await app.click('Ajouter l’élève');
    expect(app.text()).toContain('L’INE compte 11 caractères');
    app.type('INE', '');
    await app.click('Ajouter l’élève');
    expect(app.text()).toContain('Choisissez une classe.');
  });

  it('shows the pupils of a close name before creating another one', async () => {
    await openPupil();
    await fill();
    await app.click('Ajouter l’élève');
    await app.answer(URL, { id: null, namesakes: [ZOE] });
    expect(app.text()).toContain('Est-ce la même personne ?');
    expect(app.text()).toContain('12 avril 2011');
    expect(app.text()).toContain('2de B');
    await app.click('Corriger la saisie');
    expect(app.field('Prénom').value).toBe(' Zoé ');
    await app.click('Ajouter l’élève');
    await app.answer(URL, { id: null, namesakes: [ZOE] });

    await app.click('C’est quelqu’un d’autre, créer sa fiche');
    const request = app.http.expectOne(URL);
    expect(request.request.body.notThese).toEqual(['p1']);
    request.flush({ success: true, data: { id: 'p9', namesakes: [] } });
    await app.settle();
    expect(address()).toBe('/personnes/p9');
    app.http.match(() => true);
  });

  it('enrols a former pupil again instead of creating them twice', async () => {
    await openPupil();
    await fill();
    await app.click('Ajouter l’élève');
    await app.answer(URL, {
      id: null,
      namesakes: [{ ...ZOE, leftOn: '2025-07-04' }],
    });
    expect(app.text()).toContain('départ le 4 juillet 2025');
    await app.click('Réinscrire Zoé Quillivic en 2de A');
    const request = app.http.expectOne('/api/groups/c1/pupils');
    expect(request.request.body).toEqual({
      pupilIds: ['p1'],
      from: '2026-10-01',
    });
    request.flush({ success: true, data: null });
    await app.settle();
    expect(address()).toBe('/personnes/p1');
    app.http.match(() => true);
  });

  it('does not offer another record for the same national number', async () => {
    await openPupil();
    await fill();
    await app.click('Ajouter l’élève');
    await app.answer(URL, {
      id: null,
      namesakes: [{ ...ZOE, hasSameNumber: true }],
    });
    expect(app.text()).toContain('Même INE');
    expect(() =>
      app.button('C’est quelqu’un d’autre, créer sa fiche'),
    ).toThrow();
  });

  it('explains that the pupil is out of reach', async () => {
    await openPupil();
    await fill();
    await app.click('Ajouter l’élève');
    await app.refuse(URL, 409, 'E_PUPIL_ELSEWHERE');
    expect(app.text()).toContain('Un élève que vous ne suivez pas');
    expect(app.field('Prénom').value).toBe(' Zoé ');
  });

  it('adds a guardian once their pupil is chosen', async () => {
    await open();
    await app.click('Ajouter une personne');
    await choose('Responsable');
    app.type('Élève concerné', 'quil');
    await new Promise((resolve) => setTimeout(resolve, 300));
    const request = app.http.expectOne((one) => one.url === '/api/people');
    expect(request.request.params.get('kind')).toBe('pupil');
    request.flush({
      success: true,
      data: { total: 1, people: [{ ...ZOE, classes: ['2de B'], roles: [] }] },
    });
    await app.settle();
    app.element
      .querySelector<HTMLElement>('[aria-label="Noms trouvés"] button')!
      .click();
    await app.settle();
    await app.answer('/api/pupils/p1', { ...ZOE, guardians: [] });
    expect(app.text()).toContain('Responsable de Zoé Quillivic');
    expect(
      app.element.querySelector('gadia-guardian-form ae-search-field'),
    ).not.toBeNull();
  });

  it('only offers what the person can do', async () => {
    const actions = ['family_account.manage', 'staff.manage'];
    await open({ ...JADE, actions });
    await app.click('Ajouter une personne');
    await app.answer('/api/levels', []);
    expect(app.text()).toContain('Donner le rôle');
    expect(() => app.field('Responsable')).toThrow();
  });

  it('is not offered without any of these rights', async () => {
    await open({ ...JADE, actions: ['family_account.manage'] });
    expect(() => app.button('Ajouter une personne')).toThrow();
  });
});
