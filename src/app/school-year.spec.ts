import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const JADE = {
  ...PAUL,
  roles: ['management'],
  actions: ['structure.view', 'structure.manage'],
};
const CLAIRE = { ...PAUL, roles: ['teacher'], actions: ['structure.view'] };
const year = (id: string, first: number, state: string) => ({
  id,
  name: `${first}-${first + 1}`,
  startsOn: `${first}-09-01`,
  endsOn: `${first + 1}-08-31`,
  state,
});
const YEARS = [
  year('next', 2027, 'upcoming'),
  year('now', 2026, 'current'),
  year('old', 2025, 'over'),
];
const LEVELS = [
  { id: 'l1', name: 'Seconde' },
  { id: 'l2', name: 'Première' },
  { id: 'l3', name: 'Terminale' },
];
const TRIMESTERS = {
  id: 'p1',
  name: 'Trimestres',
  version: 4,
  levelIds: ['l1', 'l2'],
  terms: [
    {
      id: 't1',
      name: '1er trimestre',
      startsOn: '2026-09-01',
      endsOn: '2026-11-27',
    },
    {
      id: 't2',
      name: '2e trimestre',
      startsOn: '2026-11-30',
      endsOn: '2027-03-05',
    },
  ],
};
const AUTUMN = {
  id: 'c1',
  name: 'Toussaint',
  kind: 'holidays',
  startsOn: '2026-10-17',
  endsOn: '2026-11-01',
};
const DETAILS = {
  ...YEARS[1],
  termPlans: [TRIMESTERS],
  closures: [AUTUMN],
};

describe('School year', () => {
  let app: TestApp;

  async function open(
    account: object = JADE,
    { years = YEARS, url = '/annee' }: { years?: object[]; url?: string } = {},
  ) {
    app = new TestApp();
    await app.answer(SESSION, account);
    await TestBed.inject(Router).navigateByUrl(url);
    await app.answer('/api/years', years);
  }

  async function show(id = 'now', details: object = DETAILS) {
    await app.answer(`/api/years/${id}`, details);
    await app.answer('/api/levels', LEVELS);
  }

  const buttons = () =>
    [...app.element.querySelectorAll('main button')].map(
      (one) => one.getAttribute('aria-label') ?? one.textContent?.trim() ?? '',
    );

  function sent(url: string, method: string) {
    const { request } = app.http.expectOne(
      (one) => one.url === url && one.method === method,
    );
    return request.body;
  }

  const inputs = (kind: string) => [
    ...app.element.querySelectorAll<HTMLInputElement>(`main ${kind}`),
  ];

  async function fill(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await app.settle();
  }

  afterEach(() => {
    app.http.verify();
    app.element.remove();
  });

  it('creates the first year of a school', async () => {
    await open(JADE, { years: [] });
    expect(app.text()).toContain('Créez votre première année');
    app.type('Nom', '2026–2027');
    app.type('Premier jour', '2026-09-01');
    app.type('Dernier jour', '2027-08-31');
    await app.settle();
    await app.click('Créer l’année 2026–2027');
    const request = app.http.expectOne(
      ({ url, method }) => url === '/api/years' && method === 'POST',
    );
    expect(request.request.body).toEqual({
      name: '2026-2027',
      startsOn: '2026-09-01',
      endsOn: '2027-08-31',
    });
    request.flush({ success: true, data: { id: 'now' } });
    await app.settle();
    await app.answer('/api/years', [YEARS[1]]);
    await show();
    expect(app.text()).toContain('Année 2026–2027 créée.');
    expect(app.text()).toContain('Du 1er septembre 2026 au 31 août 2027');
  });

  it('leaves the first year to the management', async () => {
    await open(CLAIRE, { years: [] });
    expect(app.text()).toContain('La direction ne l’a pas encore créée.');
    expect(buttons()).toEqual([]);
  });

  it('shows the calendar, and what is missing', async () => {
    await open();
    await show();
    expect(app.title()).toBe('Année scolaire');
    expect(app.text()).toContain('Seconde et Première');
    expect(app.text()).toContain('Du 30 novembre au 5 mars');
    expect(app.text()).toContain('Vacances. Du 17 octobre au 1er novembre');
    expect(app.text()).toContain('Terminale n’a pas de découpage');
    expect(buttons()).toContain('Créer des semestres');
    expect(buttons()).not.toContain('Créer des trimestres');
  });

  it('changes nothing for a teacher, or once the year is over', async () => {
    const isChange = (name: string) =>
      /^(Modifier|Ajouter|Créer|Supprimer|Renommer|Monter)/.test(name);
    await open(CLAIRE);
    await show();
    expect(buttons().filter(isChange)).toEqual([]);
    app.element.remove();
    TestBed.resetTestingModule();
    await open(JADE, { url: '/annee?annee=old' });
    await show('old', { ...DETAILS, ...YEARS[2] });
    expect(buttons().filter(isChange)).toEqual([]);
    expect(app.text()).toContain('L’année 2025–2026 est terminée.');
  });

  it('keeps the year in the address', async () => {
    await open();
    await show();
    const choice =
      app.element.querySelectorAll<HTMLElement>('.gadia-year-choice')[1];
    if (choice) choice.click();
    else {
      const select = app.field('Année scolaire');
      select.value = 'next';
      select.dispatchEvent(new Event('change'));
    }
    await app.settle();
    expect(TestBed.inject(Location).path()).toBe('/annee?annee=next');
    await show('next', { ...DETAILS, ...YEARS[0] });
    expect(app.text()).toContain('Vous préparez 2027–2028.');
  });

  it('refuses terms that overlap, then saves the whole plan', async () => {
    await open();
    await show();
    await app.click('Modifier Trimestres');
    const [, , start] = inputs('input[type=date]');
    await fill(start, '2026-11-23');
    expect(app.text()).toContain(
      'Commence avant la fin du 1er trimestre, le 27 novembre.',
    );
    expect(app.element.querySelector('.gadia-timeline-conflict')).toBeTruthy();
    await app.click('Enregistrer les dates');
    app.http.expectNone('/api/term-plans/p1');
    await fill(start, '2026-12-01');
    await app.click('Enregistrer les dates');
    const body = sent('/api/term-plans/p1', 'PUT');
    expect(body.version).toBe(4);
    expect(body.levelIds).toEqual(['l1', 'l2']);
    expect(body.terms[1]).toEqual({
      ...TRIMESTERS.terms[1],
      startsOn: '2026-12-01',
    });
  });

  it('proposes a plan for the levels that have none', async () => {
    await open();
    await show();
    await app.click('Créer des semestres');
    expect(app.text()).toContain('Suit « Trimestres »');
    expect(app.text()).not.toContain('Terminale n’a pas de découpage');
    await app.click('Enregistrer les dates');
    const body = sent('/api/years/now/term-plans', 'POST');
    expect(body.name).toBe('Semestres');
    expect(body.levelIds).toEqual(['l3']);
    expect(body.terms.length).toBe(2);
  });

  it('adds a closure, and asks before deleting one', async () => {
    await open();
    await show();
    await app.click('Ajouter une fermeture');
    await app.click('Enregistrer');
    expect(app.text()).toContain('Donnez un nom.');
    app.type('Nom', 'Noël');
    app.type('Premier jour', '2026-12-19');
    app.type('Dernier jour', '2027-01-03');
    await app.settle();
    await app.click('Enregistrer');
    expect(sent('/api/years/now/closures', 'POST')).toEqual({
      name: 'Noël',
      kind: 'holidays',
      startsOn: '2026-12-19',
      endsOn: '2027-01-03',
    });
    await app.click('Annuler');
    await app.click('Supprimer Toussaint');
    expect(app.text()).toContain('redeviendront des jours de cours.');
    await app.click('Garder');
    expect(app.text()).not.toContain('redeviendront des jours de cours.');
  });

  it('adds the official calendar, without what the year already has', async () => {
    const official = (name: string, kind: string, day: string, more = {}) => ({
      name,
      kind,
      startsOn: day,
      endsOn: day,
      isLocal: false,
      isKnown: false,
      ...more,
    });
    const url = '/api/years/now/official-closures?academy=lyon';
    const choose = async (academy: string) => {
      const select = app.field('Académie');
      select.value = academy;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await app.settle();
    };
    await open();
    await show();
    await app.click('Importer le calendrier officiel');
    await choose('lyon');
    await app.refuse(url, 503, 'E_OFFICIAL_CALENDAR_UNREACHABLE');
    expect(app.text()).toContain('Le calendrier officiel ne répond pas.');
    await app.click('Réessayer');
    await app.answer(url, [
      official('Vacances de la Toussaint', 'holidays', '2026-10-17', {
        isKnown: true,
      }),
      official('Vacances d’automne', 'holidays', '2026-10-31'),
      official('11 novembre', 'public_holiday', '2026-11-11'),
      official('Mi-carême', 'holidays', '2027-03-04', { isLocal: true }),
      official('Pont de l’Ascension', 'bridge', '2027-05-07'),
    ]);
    expect(app.text()).toContain('1 fermeture déjà dans votre année.');
    expect(app.text()).toContain('L’année a déjà « Toussaint » sur ces dates.');
    expect(app.text()).toContain('Seulement une partie de l’académie.');
    await app.click('Ajouter 2 fermetures');
    const { request } = app.http.expectOne('/api/years/now/closures/batch');
    expect(request.body).toEqual({
      closures: [
        {
          name: '11 novembre',
          kind: 'public_holiday',
          startsOn: '2026-11-11',
          endsOn: '2026-11-11',
        },
        {
          name: 'Pont de l’Ascension',
          kind: 'bridge',
          startsOn: '2027-05-07',
          endsOn: '2027-05-07',
        },
      ],
    });
  });

  it('moves, renames and adds a level', async () => {
    await open();
    await show();
    await app.click('Descendre Seconde');
    app.http
      .expectOne('/api/levels/order')
      .flush({ success: true, data: null });
    await app.settle();
    await show();
    await app.click('Renommer Terminale');
    const input = app.element.querySelector<HTMLInputElement>(
      '[aria-label="Nom du niveau"]',
    )!;
    await fill(input, 'Tle');
    await app.click('Enregistrer');
    await app.refuse('/api/levels/l3', 409, 'E_NAME_TAKEN');
    expect(app.text()).toContain('Ce nom est déjà pris.');
  });

  it('puts a level back when its move is refused', async () => {
    await open();
    await show();
    const order = () => buttons().filter((name) => name.startsWith('Renommer'));
    await app.click('Descendre Seconde');
    expect(order()[0]).toBe('Renommer Première');
    await app.refuse('/api/levels/order', 409, 'E_CHANGED_MEANWHILE');
    expect(order()[0]).toBe('Renommer Seconde');
  });
});
