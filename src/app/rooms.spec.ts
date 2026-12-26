import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { nameSeries, readCapacity } from '@features/rooms/room-list';

import { PAUL, TestApp } from './testing';

const JADE = {
  ...PAUL,
  roles: ['management'],
  actions: ['structure.view', 'structure.manage'],
};
const CLAIRE = { ...PAUL, roles: ['teacher'], actions: ['structure.view'] };
const MAIN = { id: 's1', name: 'Bâtiment principal', address: null };
const ANNEX = { id: 's2', name: 'Annexe', address: null };
const TYPES = [
  { id: 't1', name: 'Salle de cours' },
  { id: 't2', name: 'Sport' },
];
const room = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  siteId: 's1',
  capacity: 35,
  isActive: true,
  typeIds: ['t1'],
  ...more,
});
const ROOMS = [
  room('r1', 'B201'),
  room('r2', 'A015', { isActive: false }),
  room('r3', 'Gymnase', { siteId: 's2', capacity: null, typeIds: ['t2'] }),
];

describe('Rooms', () => {
  let app: TestApp;

  async function answerAll(rooms: object[], sites: object[]) {
    await app.answer('/api/rooms', rooms);
    await app.answer('/api/sites', sites);
    await app.answer('/api/room-types', TYPES);
  }

  async function open(
    account: object = JADE,
    rooms: object[] = ROOMS,
    sites: object[] = [MAIN, ANNEX],
  ) {
    app = new TestApp();
    await app.answer('/api/auth/session', account);
    await TestBed.inject(Router).navigateByUrl('/salles');
    await answerAll(rooms, sites);
  }

  function sent(url: string, method: string) {
    const call = app.http.expectOne(
      (one) => one.url === url && one.method === method,
    );
    return call.request.body;
  }

  async function edit(name: string) {
    const button = [
      ...app.element.querySelectorAll<HTMLElement>('main button'),
    ].find(
      (one) =>
        one.getAttribute('aria-label') === `Modifier ${name}` ||
        one.querySelector('.ae-strong')?.textContent?.trim() === name,
    )!;
    button.click();
    await app.settle();
  }

  it('shows the rooms site by site, and finds one', async () => {
    await open();
    expect(app.text()).toContain('2 salles en service, 1 hors service');
    expect(app.text()).toContain('Annexe');
    const search = async (text: string) => {
      const field =
        app.element.querySelector<HTMLInputElement>('search input')!;
      field.value = text;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await app.settle();
    };
    await search('gymn');
    expect(app.text()).not.toContain('B201');
    await search('zzz');
    expect(app.text()).toContain('Aucune salle trouvée');
    await app.click('Effacer la recherche et les filtres');
    expect(app.text()).toContain('B201');
  });

  it('changes nothing for a teacher', async () => {
    await open(CLAIRE);
    expect(app.text()).toContain('B201');
    expect(app.text()).not.toContain('Créer une salle');
    expect(app.text()).not.toContain('Sites et types');
  });

  it('refuses a name already taken on the site, then saves', async () => {
    await open();
    await edit('B201');
    app.type('Nom', 'a015');
    await app.settle();
    expect(app.text()).toContain('« a015 » existe déjà sur ce site.');
    await app.click('Enregistrer');
    app.http.expectNone('/api/rooms/r1');
    app.type('Nom', 'B202');
    app.type('Capacité', '30 places');
    await app.settle();
    await app.click('Enregistrer');
    expect(sent('/api/rooms/r1', 'PATCH')).toEqual({
      name: 'B202',
      siteId: 's1',
      typeIds: ['t1'],
      capacity: 30,
    });
  });

  it('proposes to close a room that cannot be deleted', async () => {
    await open();
    await edit('B201');
    await app.click('Supprimer cette salle');
    await app.click('Supprimer');
    await app.refuse('/api/rooms/r1', 409, 'E_IN_USE');
    expect(app.text()).toContain('Mettez-la plutôt hors service.');
    await app.click('Mettre hors service');
    expect(app.text()).toContain('Mettre « B201 » hors service ?');
    await app.click('Mettre hors service');
    expect(sent('/api/rooms/r1', 'PATCH')).toEqual({ isActive: false });
  });

  it('creates the first rooms in a series', async () => {
    await open(JADE, [], []);
    await app.click('Ajouter une série de salles');
    app.type('De', 'C201');
    app.type('À', 'C203');
    await app.settle();
    expect(app.text()).toContain('Aperçu : 3 salles');
    await app.click('Créer 3 salles');
    expect(sent('/api/rooms', 'POST')).toEqual({
      names: ['C201', 'C202', 'C203'],
      siteId: null,
      typeIds: [],
      capacity: null,
    });
  });

  it('leaves out of a series the rooms that exist', async () => {
    await open();
    await app.click('Ajouter une série');
    app.type('De', 'B201');
    app.type('À', 'B203');
    await app.settle();
    expect(app.text()).toContain('B201 existe déjà.');
    await app.click('Créer les 2 autres salles');
    expect(sent('/api/rooms', 'POST').names).toEqual(['B202', 'B203']);
  });

  it('renames, adds and deletes a type', async () => {
    await open(JADE, [room('r1', 'B201')], [MAIN]);
    await app.click('Types de salle');
    expect(app.text()).not.toContain('Supprimer un site');
    const name = app.element.querySelector<HTMLInputElement>(
      '[aria-label="Nom du type 1"]',
    )!;
    name.value = 'sport';
    name.dispatchEvent(new Event('change'));
    await app.settle();
    expect(app.text()).toContain('« sport » existe déjà.');
    name.value = 'Cours';
    name.dispatchEvent(new Event('change'));
    await app.settle();
    const rename = app.http.expectOne('/api/room-types/t1');
    expect(rename.request.body).toEqual({ name: 'Cours' });
    rename.flush({ success: true, data: null });
    await app.settle();
    await answerAll([room('r1', 'B201')], [MAIN]);
    await app.click('Supprimer Sport');
    expect(sent('/api/room-types/t2', 'DELETE')).toBeNull();
  });

  it('names a series', () => {
    expect(nameSeries('A098', 'A101').names).toEqual([
      'A098',
      'A099',
      'A100',
      'A101',
    ]);
    expect(nameSeries('B201', 'C210').problem).toContain('qui se suivent');
    expect(nameSeries('B210', 'B201').names).toEqual([]);
    expect(nameSeries('1', '101').problem).toContain('en ferait 101');
    expect(readCapacity('')).toBeNull();
    expect(readCapacity('35 places')).toBe(35);
  });
});
