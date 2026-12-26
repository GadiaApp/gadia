import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { PAUL, TestApp } from './testing';

const JADE = {
  ...PAUL,
  login: 'jade.brun',
  firstName: 'Jade',
  lastName: 'Brun',
  roles: ['management'],
  actions: ['structure.view', 'import.run'],
};
const YEARS = [
  {
    id: 'now',
    name: '2020-2990',
    startsOn: '2020-09-01',
    endsOn: '2990-08-31',
    state: 'current',
  },
];
const IMPORT = {
  id: 'i1',
  yearId: 'now',
  source: 'official',
  state: 'draft',
  failure: null,
  counts: [],
  openDoubts: 0,
  fingerprint: null,
  author: { id: 'p1', firstName: 'Karim', lastName: 'Picard' },
  createdAt: '2026-12-24T10:00:00.000Z',
  expiresAt: '2026-12-31T10:00:00.000Z',
  appliedAt: null,
};
const MISSING = [
  'sts',
  'siecle_nomenclature',
  'siecle_structures',
  'siecle_pupils',
  'siecle_guardians',
];
const OFFICIAL = {
  ...IMPORT,
  files: [],
  officialFiles: [],
  schoolCode: null,
  isSchoolKnown: false,
  waitingAccesses: [],
  missing: MISSING,
};
const FIELDS = [
  { field: 'lastName', isRequired: true },
  { field: 'firstName', isRequired: true },
  { field: 'birthDate', isRequired: true },
  { field: 'className', isRequired: false },
];
const PUPILS = {
  id: 'f1',
  name: 'eleves.csv',
  kind: 'pupils',
  rowCount: 600,
  columns: [
    { header: 'NOM', examples: ['Barbier', 'Boyer', ''], field: 'lastName' },
    {
      header: 'PRENOM',
      examples: ['Maël', 'Manon', 'Émile'],
      field: 'firstName',
    },
    { header: 'Arrivée', examples: ['12/04/2011', '', ''], field: null },
  ],
  fields: FIELDS,
  mistake: { code: 'E_COLUMN_MISSING', fields: ['birthDate'] },
};
const CSV = { ...OFFICIAL, source: 'csv', files: [PUPILS], missing: [] };
const READY = {
  ...PUPILS,
  columns: PUPILS.columns.map((column) => ({
    ...column,
    field: column.field ?? 'birthDate',
  })),
  mistake: null,
};

const ONE = '/api/imports/i1';

describe('Import', () => {
  let app: TestApp;
  const address = () => TestBed.inject(Location).path();
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const enter = async (url: string, account: object = JADE) => {
    await app.answer('/api/auth/session', account);
    await app.answer('/api/years', YEARS);
    app.http.match('/api/staff/alerts');
    await go(url);
  };
  const open = async (found: object) => {
    await enter('/classes/importer/i1');
    await app.answer(ONE, found);
  };
  const drop = async (...files: File[]) => {
    const input =
      app.element.querySelector<HTMLInputElement>('input[type=file]')!;
    const list = new DataTransfer();
    for (const file of files) list.items.add(file);
    input.files = list.files;
    input.dispatchEvent(new Event('change'));
    await app.settle();
  };
  const choose = async (label: string, value: string) => {
    const field = app.field(label);
    field.value = value;
    field.dispatchEvent(new Event('change'));
    await app.settle();
  };
  const isDisabled = (name: string) =>
    (app.button(name) as HTMLButtonElement).disabled;
  const sent = (method: string, url: string) =>
    app.http.expectOne((one) => one.method === method && one.url === url);

  beforeEach(() => {
    spyOn(window, 'matchMedia').and.returnValue({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as MediaQueryList);
    app = new TestApp();
  });
  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  it('is refused without the right to import', async () => {
    await enter('/classes/importer', { ...JADE, actions: ['structure.view'] });
    expect(app.title()).toBe('Accès refusé');
  });

  it('chooses a source, then opens the import', async () => {
    await enter('/classes/importer');
    await app.answer('/api/imports', []);
    expect(app.text()).toContain('Où trouver ces fichiers');
    const template = app.button('Élèves') as HTMLAnchorElement;
    expect(template.getAttribute('href')).toBe('/api/import-templates/pupils');
    const [, csv] =
      app.element.querySelectorAll<HTMLInputElement>('input[type=radio]');
    csv.click();
    await app.click('Déposer les fichiers');
    const create = sent('POST', '/api/imports');
    expect(create.request.body).toEqual({ yearId: 'now', source: 'csv' });
    create.flush({ success: true, data: { id: 'i1' } });
    await app.settle();
    expect(address()).toBe('/classes/importer/i1');
    await app.answer(ONE, { ...CSV, files: [] });
    expect(app.text()).toContain('CSV');
  });

  it('continues or gives up the import that somebody left open', async () => {
    await enter('/classes/importer');
    await app.answer('/api/imports', [
      { ...IMPORT, id: 'old', state: 'applied' },
      IMPORT,
    ]);
    expect(app.text()).toContain('Karim Picard a commencé un import');
    expect(app.element.querySelector('input[type=radio]')).toBeNull();
    app.page.ask.and.returnValue(true);
    await app.click('Abandonner cet import');
    sent('DELETE', ONE).flush({ success: true, data: null });
    await app.settle();
    await app.answer('/api/imports', []);
    expect(app.text()).toContain('Où trouver ces fichiers');
  });

  it('sends the files one by one, and explains each refusal', async () => {
    await open(OFFICIAL);
    expect(isDisabled('Vérifier les données')).toBeTrue();
    await drop(new File(['a'], 'sts.xml'), new File(['b'], 'Eleves.xml'));
    const first = sent('POST', `${ONE}/official-files`);
    expect(first.request.body.get('file').name).toBe('sts.xml');
    first.flush({ success: true, data: [] });
    await app.settle();
    await app.refuse(`${ONE}/official-files`, 422, 'E_FILE_OTHER_YEAR');
    await app.answer(ONE, {
      ...OFFICIAL,
      officialFiles: [{ id: 'f1', name: 'sts.xml', kind: 'sts', rowCount: 9 }],
      missing: MISSING.slice(1),
    });
    expect(app.text()).toContain('1 fichier refusé');
    expect(app.text()).toContain('Ce fichier concerne une autre année');
    expect(app.text()).toContain('Les élèves ne seront pas mis à jour');
    expect(isDisabled('Continuer sans les responsables')).toBeTrue();
    await app.click('Ignorer Eleves.xml');
    expect(isDisabled('Continuer sans les responsables')).toBeFalse();
  });

  it('forgets a refusal when the same file is accepted', async () => {
    await open(OFFICIAL);
    const file = new File(['a'], 'sts.xml');
    await drop(file);
    await app.refuse(`${ONE}/official-files`, 422, 'E_FILE_UNREADABLE');
    await app.answer(ONE, OFFICIAL);
    expect(app.text()).toContain('Ce fichier est illisible');
    await drop(file);
    await app.answer(`${ONE}/official-files`, []);
    await app.answer(ONE, OFFICIAL);
    expect(app.text()).not.toContain('Ce fichier est illisible');
  });

  it('does not send a file that is not of the right sort', async () => {
    await open(OFFICIAL);
    await drop(new File(['a'], 'photo.png'));
    expect(app.text()).toContain('Gadia attend un fichier XML ou ZIP');
  });

  it('removes a file', async () => {
    await open(CSV);
    await app.click('Changer les fichiers');
    await app.click('Retirer eleves.csv');
    sent('DELETE', `${ONE}/files/f1`).flush({ success: true, data: null });
    await app.settle();
    await app.answer(ONE, { ...CSV, files: [] });
    expect(isDisabled('Associer les colonnes')).toBeTrue();
  });

  it('asks for the missing columns before it compares the files', async () => {
    await open(CSV);
    expect(app.text()).toContain('Il manque la date de naissance');
    expect(app.text()).toContain('Barbier, Boyer, vide');
    expect(isDisabled('Vérifier les données')).toBeTrue();
    await choose('Champ de Gadia pour Arrivée', 'birthDate');
    const change = sent('PUT', `${ONE}/files/f1/columns`);
    expect(change.request.body).toEqual({
      kind: 'pupils',
      columns: ['lastName', 'firstName', 'birthDate'],
    });
    change.flush({ success: true, data: READY });
    await app.settle();
    expect(app.text()).not.toContain('Il manque');
    await app.click('Vérifier les données');
    sent('POST', `${ONE}/check`).flush({ success: true, data: null });
    await app.settle();
    await app.answer(ONE, { ...CSV, state: 'checking' });
    expect(app.text()).toContain('Gadia compare vos fichiers');
  });

  it('keeps the last choice when two are made quickly', async () => {
    await open(CSV);
    await choose('Champ de Gadia pour Arrivée', 'birthDate');
    await choose('Champ de Gadia pour Arrivée', 'className');
    const first = sent('PUT', `${ONE}/files/f1/columns`);
    first.flush({ success: true, data: READY });
    await app.settle();
    expect(app.field('Champ de Gadia pour Arrivée').value).toBe('className');
    const second = sent('PUT', `${ONE}/files/f1/columns`);
    expect(second.request.body.columns[2]).toBe('className');
    second.flush({ success: true, data: PUPILS });
    await app.settle();
  });

  it('keeps what it can when the file is about something else', async () => {
    await open(CSV);
    await choose('Contenu de eleves.csv', 'teachers');
    const empty = sent('PUT', `${ONE}/files/f1/columns`);
    expect(empty.request.body).toEqual({
      kind: 'teachers',
      columns: [null, null, null],
    });
    const fields = FIELDS.slice(0, 2);
    const columns = PUPILS.columns.map((one) => ({ ...one, field: null }));
    empty.flush({
      success: true,
      data: { ...PUPILS, kind: 'teachers', fields, columns },
    });
    await app.settle();
    const again = sent('PUT', `${ONE}/files/f1/columns`);
    expect(again.request.body).toEqual({
      kind: 'teachers',
      columns: ['lastName', 'firstName', null],
    });
    again.flush({
      success: true,
      data: { ...PUPILS, kind: 'teachers', fields, mistake: null },
    });
    await app.settle();
    expect(app.field('Contenu de eleves.csv').value).toBe('teachers');
  });

  it('numbers the columns that a colleague cannot read', async () => {
    const columns = PUPILS.columns.map((one) => ({
      ...one,
      header: '',
      examples: [],
    }));
    await open({ ...CSV, files: [{ ...PUPILS, columns }] });
    expect(app.text()).toContain('Colonne 3');
    expect(app.text()).toContain('Seule la personne qui a envoyé ce fichier');
  });

  it('says that a comparison has failed', async () => {
    await open({ ...OFFICIAL, failure: 'CHECK_FAILED' });
    expect(app.text()).toContain('La comparaison n’a pas abouti');
  });
});
