import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { today } from '@shared/dates';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const JADE = {
  ...PAUL,
  login: 'jade.brun',
  firstName: 'Jade',
  lastName: 'Brun',
  roles: ['management'],
  actions: [
    'pupil.identity',
    'family_account.manage',
    'pupil.enrol',
    'class.manage',
    'structure.view',
    'structure.manage',
  ],
};
const CLAIRE = {
  ...JADE,
  login: 'claire.martin',
  roles: ['teacher'],
  actions: ['pupil.identity', 'structure.view'],
};
const YEARS = [
  {
    id: 'next',
    name: '2997-2998',
    startsOn: '2997-09-01',
    endsOn: '2998-08-31',
    state: 'upcoming',
  },
  {
    id: 'now',
    name: '2020-2990',
    startsOn: '2020-09-01',
    endsOn: '2990-08-31',
    state: 'current',
  },
  {
    id: 'old',
    name: '2018-2019',
    startsOn: '2018-09-01',
    endsOn: '2019-08-31',
    state: 'over',
  },
];
const LEVELS = [
  { id: 'l2', name: 'Seconde' },
  { id: 'l1', name: 'Première' },
];
const MARTIN = { id: 'p1', firstName: 'Claire', lastName: 'Martin' };
const FAURE = { id: 'p2', firstName: 'Hélène', lastName: 'Faure' };
const ENZO = { id: 'p3', firstName: 'Enzo', lastName: 'Rey' };
const group = (id: string, name: string, more: object = {}) => ({
  id,
  name,
  kind: 'class',
  level: LEVELS[0],
  pupils: 30,
  headTeachers: [MARTIN],
  courses: 6,
  coursesWithoutTeacher: 0,
  ...more,
});
const GROUPS = [
  group('g3', '1re A', { level: LEVELS[1], headTeachers: [] }),
  group('g1', '2de A', { headTeachers: [FAURE] }),
  group('g2', '2de B', { coursesWithoutTeacher: 1 }),
  group('g4', 'Espagnol 2de 1', {
    kind: 'group',
    pupils: 0,
    headTeachers: [],
    courses: 1,
  }),
];
const teaching = (
  teacher: object,
  startsOn: string,
  endsOn: string | null,
) => ({
  id: `t-${startsOn}`,
  teacher,
  startsOn,
  endsOn,
});
const course = (id: string, name: string, more: object = {}) => ({
  id,
  subject: { id: `s-${id}`, name, shortName: name, colour: 3 },
  weeklyMinutes: 180,
  version: 1,
  groups: [{ id: 'g2', kind: 'class', name: '2de B' }],
  teachers: [teaching(MARTIN, '2020-09-01', '2990-08-31')],
  ...more,
});
const COURSES = [
  course('c1', 'Mathématiques', {
    weeklyMinutes: 150,
    teachers: [
      teaching(MARTIN, '2020-09-01', '2990-08-31'),
      teaching(ENZO, '2021-03-03', '2021-03-21'),
    ],
  }),
  course('c2', 'Physique-chimie', { teachers: [], weeklyMinutes: null }),
  course('c3', 'EPS', {
    groups: [
      { id: 'g1', kind: 'class', name: '2de A' },
      { id: 'g2', kind: 'class', name: '2de B' },
    ],
    teachers: [
      teaching(MARTIN, '2020-09-01', null),
      teaching(FAURE, '2020-09-01', '2990-08-31'),
    ],
  }),
];
const LEA = {
  id: 'e1',
  firstName: 'Léa',
  lastName: 'Martin',
  others: [{ id: 'g4', kind: 'group', name: 'Espagnol 2de 1' }],
  arrivedOn: null,
  leavesOn: null,
};
const NOE = {
  id: 'e2',
  firstName: 'Noé',
  lastName: 'Petit',
  others: [],
  arrivedOn: '2021-01-11',
  leavesOn: null,
};
const SHEET = {
  id: 'g2',
  kind: 'class',
  name: '2de B',
  level: LEVELS[0],
  year: { id: 'now', name: '2020-2990', state: 'current' },
  headTeachers: [MARTIN],
  pupils: [LEA, NOE],
  courses: COURSES,
};

describe('Classes', () => {
  let app: TestApp;
  const address = () => TestBed.inject(Location).path();
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const signIn = async (account: object) => {
    await app.answer(SESSION, account);
    await app.answer('/api/years', YEARS);
  };
  const open = async (
    url = '/classes',
    { groups = GROUPS, account = JADE as object, year = 'now' } = {},
  ) => {
    await signIn(account);
    await go(url);
    await app.answer('/api/levels', LEVELS);
    await app.answer(`/api/years/${year}/groups`, { pupils: 90, groups });
  };
  const fill = async (year = 'now') => {
    await app.answer(`/api/years/${year}/unplaced-pupils`, [
      {
        ...LEA,
        birthDate: '2011-03-14',
        groups: ['Espagnol 2de 1'],
        formerClass: null,
      },
      { ...NOE, birthDate: null, groups: [], formerClass: null },
    ]);
    await app.answer(`/api/years/${year}/courses`, COURSES);
  };
  const openSheet = async (sheet: object = SHEET, account: object = JADE) => {
    await signIn(account);
    await go('/classes/g2');
    await app.answer('/api/groups/g2', sheet);
  };
  const lines = () =>
    [
      ...app.element.querySelectorAll(
        'main tbody tr, main ul.gadia-lines > li',
      ),
    ].map((line) => line.textContent!.replace(/\s+/g, ' ').trim());
  const headings = () =>
    [...app.element.querySelectorAll('main h2')].map((one) =>
      one.textContent?.trim(),
    );
  const choose = async (label: string, value: string) => {
    const field = app.field(label);
    field.value = value;
    field.dispatchEvent(new Event('change'));
    await app.settle();
  };
  const search = async (text: string) => {
    const field = app.element.querySelector<HTMLInputElement>(
      'main input[role="searchbox"]',
    )!;
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await app.settle();
  };

  const inWindow = async (name: string) => {
    const buttons = app.element.querySelectorAll<HTMLElement>(
      'dialog[open] button',
    );
    const found = [...buttons].find(
      (one) => one.textContent?.replace(/\s+/g, ' ').trim() === name,
    );
    if (!found) throw new Error(`No button of the window is named ${name}`);
    found.click();
    await app.settle();
  };
  const windowText = () =>
    (app.element.querySelector('dialog[open]')?.textContent ?? '').replace(
      /\s+/g,
      ' ',
    );
  const select = async (name: string) => {
    app.element
      .querySelector<HTMLElement>(`input[aria-label="Sélectionner ${name}"]`)!
      .click();
    await app.settle();
  };
  const sent = (url: string) => app.http.expectOne(url).request;
  const accept = async (url: string, data: unknown = null) => {
    const request = app.http.expectOne(url);
    request.flush({ success: true, data });
    await app.settle();
    return request.request.body;
  };
  const listGroups = (groups: object[] = GROUPS) =>
    app.answer('/api/years/now/groups', { pupils: 90, groups });

  beforeEach(() => (app = new TestApp()));
  const teachersRequest = /^\/api\/subjects\/[^/]+\/teachers$/;

  afterEach(() => {
    app.http.match(({ url }) => teachersRequest.test(url));
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  describe('menu', () => {
    it('is hidden from a family', async () => {
      await app.answer(SESSION, PAUL);
      expect(() => app.button('Classes et groupes')).toThrow();
      await go('/classes');
      expect(app.title()).toBe('Accès refusé');
    });

    it('names the current year under the school', async () => {
      app.school = { name: 'Lycée Ferry', logo: null, canSendMail: false };
      await signIn(CLAIRE);
      const school = app.element.querySelector('.gadia-column ae-school');
      expect(school?.textContent).toContain('2020–2990');
      expect(app.button('Classes et groupes')).toBeTruthy();
    });

    it('names the current year under the logo of the application too', async () => {
      await signIn(CLAIRE);
      const menu = app.element.querySelector('.gadia-column');
      expect(menu?.textContent).toContain('2020–2990');
    });

    it('stays when the years cannot be read', async () => {
      await app.answer(SESSION, CLAIRE);
      await app.cut('/api/years');
      expect(app.button('Classes et groupes')).toBeTruthy();
      await go('/classes');
      expect(app.text()).toContain('Gadia ne répond pas');
      await app.click('Réessayer');
      await app.answer('/api/years', YEARS);
      await app.answer('/api/levels', LEVELS);
      await app.answer('/api/years/now/groups', { pupils: 90, groups: GROUPS });
      expect(headings()).toEqual(['Seconde', 'Première']);
    });
  });

  describe('list', () => {
    it('sorts the classes by level, in the order of the school', async () => {
      await open();
      await fill();
      expect(app.text()).toContain('3 classes, 1 groupe, 90 élèves');
      expect(headings()).toEqual(['Seconde', 'Première']);
      expect(app.text()).toContain('2 classes, 1 groupe');
      expect(lines().length).toBe(4);
      expect(lines()[0]).toContain('2de A');
      expect(lines()[0]).toContain('Hélène Faure');
    });

    it('tells what is missing', async () => {
      await open();
      await fill();
      const [, second, spanish, first] = lines();
      expect(second).toContain('1 enseignement sans professeur');
      expect(spanish).toContain('Aucun élève');
      expect(spanish).not.toContain('rincipal');
      expect(first).toMatch(
        /Professeur principal à choisir|principal à choisir/,
      );
    });

    it('asks nothing that a teacher cannot read', async () => {
      await open('/classes', { account: CLAIRE });
      expect(lines().length).toBe(4);
      expect(app.text()).not.toContain('À compléter');
    });

    it('opens the pupils without a class', async () => {
      await open();
      await fill();
      await app.click('2 élèves sans classe');
      expect(address()).toBe('/classes?voir=eleves');
      expect(headings()).toEqual(['2 élèves sans classe']);
      expect(lines()[0]).toContain('Martin Léa');
      expect(lines()[0]).toContain('14 mars 2011');
      await app.click('Revenir aux classes');
      expect(headings()).toEqual(['Seconde', 'Première']);
    });

    it('opens the courses without a teacher', async () => {
      await open();
      await fill();
      await app.click('1 enseignement sans professeur');
      expect(lines().length).toBe(1);
      expect(lines()[0]).toContain('Physique-chimie');
      expect(lines()[0]).toContain('2de B');
    });

    it('reads its filters in the address', async () => {
      await open('/classes?niveau=l2&type=groupe');
      await fill();
      expect(lines().length).toBe(1);
      expect(lines()[0]).toContain('Espagnol 2de 1');
      await choose('Type', '');
      expect(address()).toBe('/classes?niveau=l2');
      expect(lines().length).toBe(3);
    });

    it('finds a class or a head teacher, without the name in the address', async () => {
      await open();
      await fill();
      await search('helene');
      expect(lines().length).toBe(1);
      expect(address()).toBe('/classes');
      await search('latin');
      expect(app.text()).toContain('Aucun résultat pour « latin »');
      await app.click('Effacer la recherche et les filtres');
      expect(lines().length).toBe(4);
    });

    it('says that a school has no class yet', async () => {
      await open('/classes', { groups: [] });
      await app.answer('/api/years/now/unplaced-pupils', []);
      await app.answer('/api/years/now/courses', []);
      expect(app.text()).toContain('Aucune classe');
      expect(app.text()).not.toContain('À compléter');
    });

    it('can be asked again after a cut', async () => {
      await signIn(CLAIRE);
      await go('/classes');
      await app.answer('/api/levels', LEVELS);
      await app.cut('/api/years/now/groups');
      expect(app.text()).toContain('Gadia ne répond pas');
      await app.click('Réessayer');
      await app.answer('/api/levels', LEVELS);
      await app.answer('/api/years/now/groups', { pupils: 90, groups: GROUPS });
      expect(lines().length).toBe(4);
    });
  });

  describe('years', () => {
    it('warns that the year is being prepared', async () => {
      await open('/classes?annee=next', { year: 'next' });
      await fill('next');
      expect(app.text()).toContain('Vous préparez 2997–2998.');
      await app.click('Revenir à l’année en cours');
      await app.answer('/api/levels', LEVELS);
      await app.answer('/api/years/now/groups', { pupils: 90, groups: GROUPS });
      await fill();
      expect(address()).toBe('/classes');
      expect(app.text()).not.toContain('Vous préparez');
    });

    it('only shows a year that is over', async () => {
      await open('/classes?annee=old', { year: 'old' });
      expect(app.text()).toContain('L’année 2018–2019 est terminée.');
      expect(app.text()).not.toContain('sans professeur');
      expect(app.text()).not.toContain('À compléter');
    });

    it('changes the year and forgets the former answer', async () => {
      await open();
      const late = app.http.expectOne('/api/years/now/unplaced-pupils');
      app.http.expectOne('/api/years/now/courses');
      await choose('Année scolaire', 'old');
      expect(address()).toBe('/classes?annee=old');
      expect(late.cancelled).toBeTrue();
      await app.answer('/api/levels', LEVELS);
      await app.answer('/api/years/old/groups', { pupils: 0, groups: [] });
      expect(app.text()).toContain('Aucune classe');
    });
  });

  describe('change of class', () => {
    const start = async (groups: object[] = GROUPS) => {
      await openSheet();
      await select('Martin Léa');
      await app.click('Changer de classe');
      await listGroups(groups);
    };

    it('tells what will change before doing it', async () => {
      await start();
      await choose('Nouvelle classe', 'g1');
      const text = windowText();
      expect(text).toContain('Léa Martin');
      expect(text).toContain('Classe actuelle : 2de B');
      expect(text).toContain('Léa quitte la 2de B');
      expect(text).toContain('aujourd’hui');
      expect(text).toContain('Ceux de la 2de A le verront');
      expect(text).toContain('Léa garde le groupe Espagnol 2de 1.');
      const options = [
        ...(app.field('Nouvelle classe') as unknown as HTMLSelectElement)
          .options,
      ].map(({ textContent }) => textContent?.trim());
      expect(options).toEqual([
        'Choisir une classe',
        '2de A, 30 élèves',
        '1re A, 30 élèves',
      ]);
    });

    it('moves the pupil, and can undo it', async () => {
      await start();
      await choose('Nouvelle classe', 'g1');
      await inWindow('Changer de classe');
      expect(await accept('/api/class-changes')).toEqual({
        fromId: 'g2',
        toId: 'g1',
        pupilIds: ['e1'],
        on: today(),
      });
      await app.answer('/api/groups/g2', { ...SHEET, pupils: [NOE] });
      expect(app.text()).toContain('Léa Martin est maintenant en 2de A');
      await app.click('Annuler');
      expect(await accept('/api/class-changes')).toEqual({
        fromId: 'g1',
        toId: 'g2',
        pupilIds: ['e1'],
        on: today(),
      });
      await app.answer('/api/groups/g2', SHEET);
      expect(lines().length).toBe(2);
    });

    it('plans a change for later', async () => {
      await start();
      await choose('Nouvelle classe', 'g1');
      app.type('Date d’effet', '2989-01-12');
      await app.settle();
      await inWindow('Changer de classe');
      expect((await accept('/api/class-changes')).on).toBe('2989-01-12');
      await app.answer('/api/groups/g2', SHEET);
      expect(app.text()).toContain('Léa Martin passera en 2de A le 12 janvier');
    });

    it('warns about a class with more pupils than the others', async () => {
      await start([...GROUPS, group('g5', '2de C', { pupils: 36 })]);
      await choose('Nouvelle classe', 'g5');
      expect(windowText()).toContain('La 2de C compte déjà 36 élèves.');
      await choose('Nouvelle classe', 'g1');
      expect(windowText()).not.toContain('compte déjà');
    });

    it('stays open when the API refuses', async () => {
      await start();
      await inWindow('Changer de classe');
      expect(windowText()).toContain('Choisissez la nouvelle classe.');
      await choose('Nouvelle classe', 'g1');
      await inWindow('Changer de classe');
      await app.refuse('/api/class-changes', 409, 'E_CHANGED_MEANWHILE');
      expect(windowText()).toContain('Quelqu’un vient de changer');
    });
  });

  describe('groups of a pupil', () => {
    it('adds the pupils who are not in the group yet', async () => {
      await openSheet();
      await select('Martin Léa');
      await select('Petit Noé');
      await app.click('Ajouter à un groupe');
      await listGroups();
      await choose('Groupe', 'g4');
      expect(windowText()).toContain('Léa Martin y est déjà.');
      await inWindow('Ajouter');
      expect(await accept('/api/groups/g4/pupils')).toEqual({
        pupilIds: ['e2'],
        from: today(),
      });
      await app.answer('/api/groups/g2', SHEET);
      expect(app.text()).toContain(
        'Noé Petit est maintenant en Espagnol 2de 1',
      );
    });

    it('takes pupils out of a group', async () => {
      await openSheet({ ...SHEET, kind: 'group', name: 'Espagnol 2de 1' });
      await select('Petit Noé');
      expect(() => app.button('Changer de classe')).toThrow();
      await app.click('Retirer du groupe');
      await inWindow('Retirer');
      expect(await accept('/api/groups/g2/pupils/remove')).toEqual({
        pupilIds: ['e2'],
        on: null,
      });
      await app.answer('/api/groups/g2', { ...SHEET, pupils: [LEA] });
      expect(app.text()).toContain('Noé Petit n’est plus dans le groupe');
    });

    it('lets nobody else choose', async () => {
      await openSheet(SHEET, CLAIRE);
      expect(app.element.querySelector('main input[type=checkbox]')).toBeNull();
      expect(() => app.button('Inscrire des élèves')).toThrow();
    });

    it('changes nothing in a year that is over', async () => {
      await openSheet({
        ...SHEET,
        year: { id: 'old', name: '2018-2019', state: 'over' },
      });
      expect(app.element.querySelector('main input[type=checkbox]')).toBeNull();
      expect(() => app.button('Inscrire des élèves')).toThrow();
      expect(() => app.button('Modifier')).toThrow();
    });
  });

  describe('enrolment', () => {
    it('warns about two pupils of the same name', async () => {
      await open('/classes?voir=eleves');
      await app.answer('/api/years/now/unplaced-pupils', [
        { ...LEA, birthDate: '2011-03-14', groups: [], formerClass: null },
        {
          ...LEA,
          id: 'e9',
          birthDate: '2011-07-02',
          groups: [],
          formerClass: null,
        },
      ]);
      await app.answer('/api/years/now/courses', COURSES);
      expect(app.text()).toContain(
        'Plusieurs élèves s’appellent Léa Martin : vérifiez la date de naissance.',
      );
    });

    it('puts a pupil without a class in one', async () => {
      await open('/classes?voir=eleves');
      await fill();
      app.button('Choisir une classe pour Martin Léa').click();
      await app.settle();
      await listGroups();
      await choose('Classe', 'g1');
      await inWindow('Inscrire');
      expect(await accept('/api/groups/g1/pupils')).toEqual({
        pupilIds: ['e1'],
        from: today(),
      });
      await app.answer('/api/levels', LEVELS);
      await listGroups();
      await fill();
      expect(app.text()).toContain('Léa Martin est maintenant en 2de A');
    });

    const COMING = [
      { ...LEA, birthDate: null, groups: [], formerClass: '2de B' },
      { ...NOE, birthDate: null, groups: [], formerClass: '2de A' },
      { ...NOE, id: 'e8', birthDate: null, groups: [], formerClass: '2de B' },
    ];

    it('places the pupils of next year one present class at a time', async () => {
      await open('/classes?annee=next&voir=eleves', { year: 'next' });
      await app.answer('/api/years/next/unplaced-pupils', COMING);
      await app.answer('/api/years/next/courses', []);
      const rows = () =>
        app.element.querySelectorAll('[aria-label^="Choisir une classe pour"]')
          .length;
      expect(app.text()).toContain('3 élèves sans classe');
      expect(rows()).toBe(1);
      await choose('Classe actuelle', '2de B');
      expect(rows()).toBe(2);
      await choose('Classe actuelle', '');
      expect(rows()).toBe(3);
    });

    it('enrols a whole class for next year', async () => {
      await openSheet({
        ...SHEET,
        year: { id: 'next', name: '2997-2998', state: 'upcoming' },
        pupils: [],
      });
      await app.click('Inscrire des élèves');
      await app.answer('/api/years/next/unplaced-pupils', COMING);
      await choose('Classe actuelle', '2de B');
      await inWindow('Cocher les 2 élèves');
      await inWindow('Inscrire 2 élèves');
      const { pupilIds } = (await accept('/api/groups/g2/pupils')) as {
        pupilIds: string[];
      };
      expect(pupilIds).toEqual(['e1', 'e8']);
      await app.answer('/api/groups/g2', SHEET);
    });

    it('enrols several pupils in a class', async () => {
      await openSheet({ ...SHEET, pupils: [] });
      await app.click('Inscrire des élèves');
      await app.answer('/api/years/now/unplaced-pupils', [
        { ...LEA, birthDate: '2011-03-14', groups: [], formerClass: null },
        { ...NOE, birthDate: null, groups: [], formerClass: null },
      ]);
      await inWindow('Inscrire');
      expect(windowText()).toContain('Choisissez au moins un élève.');
      expect(windowText()).toContain('14 mars 2011');
      expect(
        app.element.querySelector('dialog[open] input[role="searchbox"]'),
      ).toBeNull();
      for (const box of app.element.querySelectorAll<HTMLElement>(
        'dialog[open] input[type=checkbox]',
      ))
        box.click();
      await app.settle();
      await inWindow('Inscrire 2 élèves');
      expect(await accept('/api/groups/g2/pupils')).toEqual({
        pupilIds: ['e1', 'e2'],
        from: today(),
      });
      await app.answer('/api/groups/g2', SHEET);
      expect(app.text()).toContain('2 élèves sont maintenant en 2de B');
    });

    it('finds a pupil by name for a group', async () => {
      await openSheet({ ...SHEET, kind: 'group', pupils: [] });
      await app.click('Inscrire des élèves');
      await listGroups();
      const typed = app.element.querySelector<HTMLInputElement>(
        'dialog[open] input[role="searchbox"]',
      )!;
      typed.value = 'petit';
      typed.dispatchEvent(new Event('input'));
      await new Promise((resolve) => setTimeout(resolve, 300));
      const asked = app.http.expectOne(({ url }) => url === '/api/people');
      expect(asked.request.params.get('kind')).toBe('pupil');
      asked.flush({
        success: true,
        data: { people: [{ ...NOE, classes: ['2de B'] }], total: 1 },
      });
      await app.settle();
      await inWindow('Petit Noé 2de B');
      await inWindow('Inscrire');
      expect((await accept('/api/groups/g2/pupils')).pupilIds).toEqual(['e2']);
      await app.answer('/api/groups/g2', SHEET);
    });
  });

  describe('classes and groups', () => {
    it('creates a class, then opens it', async () => {
      await open();
      await fill();
      await app.click('Créer une classe ou un groupe');
      await inWindow('Créer');
      expect(windowText()).toContain('Donnez un nom.');
      app.type('Nom', '2de H');
      await choose('Niveau de la classe', 'l2');
      await inWindow('Créer');
      const body = await accept('/api/years/now/groups', { id: 'g2' });
      expect(body).toEqual({ name: '2de H', kind: 'class', levelId: 'l2' });
      expect(address()).toBe('/classes/g2');
      await app.answer('/api/groups/g2', { ...SHEET, name: '2de H' });
      expect(app.title()).toBe('2de H');
    });

    it('says that a name is already taken', async () => {
      await open();
      await fill();
      await app.click('Créer une classe ou un groupe');
      app.type('Nom', '2de A');
      await inWindow('Créer');
      await app.refuse('/api/years/now/groups', 409, 'E_NAME_TAKEN');
      expect(windowText()).toContain('Ce nom est déjà pris.');
    });

    it('changes the name, and only what changed', async () => {
      await openSheet();
      await app.click('Modifier');
      await app.answer('/api/levels', LEVELS);
      expect(app.field('Nom').value).toBe('2de B');
      app.type('Nom', '2de Bis');
      await inWindow('Enregistrer');
      expect(await accept('/api/groups/g2')).toEqual({ name: '2de Bis' });
      await app.answer('/api/groups/g2', { ...SHEET, name: '2de Bis' });
      expect(app.title()).toBe('2de Bis');
    });

    it('chooses the head teacher among those who already teach', async () => {
      await openSheet();
      await app.click('Modifier');
      await app.answer('/api/levels', LEVELS);
      const typed = app.element.querySelector<HTMLInputElement>(
        'dialog[open] input[role="searchbox"]',
      )!;
      typed.value = 'rey';
      typed.dispatchEvent(new Event('input'));
      await new Promise((resolve) => setTimeout(resolve, 300));
      const asked = app.http.expectOne(({ url }) => url === '/api/teachers');
      expect(asked.request.params.get('search')).toBe('rey');
      asked.flush({
        success: true,
        data: [
          { ...ENZO, subjects: ['EPS'], isNew: false },
          { ...FAURE, subjects: [], isNew: true },
        ],
      });
      await app.settle();
      expect(windowText()).not.toContain('Faure Hélène');
      await inWindow('Rey Enzo EPS');
      app.button('Retirer Claire Martin').click();
      await app.settle();
      await inWindow('Enregistrer');
      expect(await accept('/api/groups/g2/head-teachers')).toEqual({
        teacherIds: ['p3'],
      });
      await app.answer('/api/groups/g2', { ...SHEET, headTeachers: [ENZO] });
      expect(app.text()).toContain('professeur principal : Enzo Rey');
    });

    it('deletes a class that nobody uses', async () => {
      await openSheet({ ...SHEET, pupils: [], courses: [] });
      await app.click('Supprimer');
      await inWindow('Supprimer');
      expect(sent('/api/groups/g2').method).toBe('DELETE');
    });

    it('does not offer to delete a class that is used', async () => {
      await openSheet();
      expect(() => app.button('Supprimer')).toThrow();
    });
  });

  describe('courses', () => {
    const SUBJECTS = [
      ...COURSES.map(({ subject }) => ({
        ...subject,
        code: null,
        isActive: true,
      })),
      {
        id: 's-old',
        name: 'Latin',
        shortName: 'Latin',
        colour: 2,
        code: null,
        isActive: false,
      },
    ];
    const fillPanel = async () => {
      await app.answer('/api/subjects', SUBJECTS);
      await listGroups();
    };
    const openPanel = async (button: string, sheet: object = SHEET) => {
      await openSheet(sheet);
      await app.click('Enseignements 3');
      await app.click(button);
      await fillPanel();
    };
    const pick = async (typed: string, found: object[], name: string) => {
      const field = app.element.querySelector<HTMLInputElement>(
        'dialog[open] input[role="searchbox"]',
      )!;
      field.value = typed;
      field.dispatchEvent(new Event('input'));
      await new Promise((resolve) => setTimeout(resolve, 300));
      app.http
        .expectOne(({ url }) => url === '/api/teachers')
        .flush({ success: true, data: found });
      await app.settle();
      await inWindow(name);
    };
    const NEWCOMER = { ...ENZO, subjects: [], isNew: true, origin: null };

    it('offers the teachers of the subject without a search', async () => {
      await openPanel('Choisir un professeur, Physique-chimie');
      await app.answer('/api/subjects/s-c2/teachers', [
        { ...FAURE, subjects: ['Physique-chimie'], isNew: false, origin: null },
        { ...ENZO, subjects: [], isNew: false, origin: null },
      ]);
      expect(windowText()).toContain('Professeurs de cette matière');
      await inWindow('Faure Hélène Enseigne Physique-chimie');
      expect(windowText()).toContain('Titulaire, toute l’année');
      await inWindow('Ajouter un professeur');
      expect(windowText()).not.toContain('Faure Hélène');
      expect(windowText()).toContain('Rey Enzo');
    });

    it('asks again before a guardian becomes a teacher', async () => {
      await openPanel('Choisir un professeur, Physique-chimie');
      await pick(
        'rey',
        [{ ...NEWCOMER, origin: 'guardian' }],
        'Rey Enzo Parent d’élève, ne travaille pas ici',
      );
      expect(windowText()).toContain('Enzo Rey est parent d’élève');
      await inWindow('Enregistrer');
      expect(windowText()).toContain('Confirmez d’abord');
      app.http.expectNone('/api/courses/c2');
      const box = [
        ...app.element.querySelectorAll<HTMLInputElement>(
          'dialog[open] input[type="checkbox"]',
        ),
      ];
      box[0].click();
      await app.settle();
      await inWindow('Enregistrer');
      expect((await accept('/api/courses/c2')).teachers).toEqual([
        { teacherId: 'p3' },
      ]);
      await app.answer('/api/groups/g2', SHEET);
    });

    it('asks again for each other person', async () => {
      await openPanel('Choisir un professeur, Physique-chimie');
      await pick(
        'rey',
        [{ ...NEWCOMER, origin: 'former_pupil' }],
        'Rey Enzo Ancien élève, ne travaille pas ici',
      );
      const box = () =>
        app.element.querySelector<HTMLInputElement>(
          'dialog[open] input[type="checkbox"]',
        )!;
      box().click();
      await app.settle();
      expect(box().checked).toBeTrue();
      await inWindow('Ajouter un professeur');
      await pick(
        'fau',
        [{ ...FAURE, subjects: [], isNew: true, origin: 'guardian' }],
        'Faure Hélène Parent d’élève, ne travaille pas ici',
      );
      expect(box().checked).toBeFalse();
    });

    it('creates one without a teacher', async () => {
      await openPanel('Créer un enseignement');
      expect(windowText()).toContain('Il existe même sans professeur');
      expect(windowText()).toContain('Vous pouvez enregistrer ainsi');
      expect(windowText()).not.toContain('Latin');
      await inWindow('Enregistrer');
      expect(windowText()).toContain('Choisissez une matière.');
      await choose('Matière', 's-c1');
      await choose('Classes ou groupes concernés', 'g4');
      app.type('Durée par semaine', '1,5');
      await inWindow('Enregistrer');
      expect(await accept('/api/years/now/courses', { id: 'c9' })).toEqual({
        subjectId: 's-c1',
        groupIds: ['g2', 'g4'],
        weeklyMinutes: 90,
        teachers: [],
      });
      await app.answer('/api/groups/g2', SHEET);
      expect(app.text()).toContain('L’enseignement est créé.');
    });

    it('refuses an impossible duration', async () => {
      await openPanel('Modifier Mathématiques');
      expect(app.field('Durée par semaine').value).toBe('2,5');
      app.type('Durée par semaine', 'trois');
      await inWindow('Enregistrer');
      expect(windowText()).toContain('Écrivez la durée en heures');
    });

    it('chooses a teacher from what is missing', async () => {
      await openPanel('Choisir un professeur, Physique-chimie');
      await pick(
        'fau',
        [{ ...FAURE, subjects: ['EPS'], isNew: false }],
        'Faure Hélène Enseigne EPS',
      );
      expect(windowText()).toContain('Titulaire, toute l’année');
      expect(windowText()).not.toContain('pourra voir des élèves');
      await inWindow('Enregistrer');
      const body = await accept('/api/courses/c2');
      expect(body).toEqual({
        subjectId: 's-c2',
        groupIds: ['g2'],
        weeklyMinutes: null,
        version: 1,
        teachers: [{ teacherId: 'p2' }],
      });
      await app.answer('/api/groups/g2', SHEET);
    });

    it('adds a substitute, and warns about their password', async () => {
      await openPanel('Choisir un professeur, Physique-chimie', {
        ...SHEET,
        courses: [
          COURSES[0],
          { ...COURSES[1], teachers: [] },
          course('c4', 'Français'),
        ],
      });
      await inWindow('Annuler');
      await app.click('Modifier Français');
      await fillPanel();
      await inWindow('Ajouter un remplaçant');
      await pick(
        'rey',
        [NEWCOMER],
        'Rey Enzo N’enseigne pas encore cette année',
      );
      expect(windowText()).toContain('Enzo Rey pourra voir des élèves.');
      expect(windowText()).toContain('à un administrateur');
      app.type('Début', '2989-03-21');
      app.type('Fin', '2989-03-03');
      await app.settle();
      await inWindow('Enregistrer');
      expect(windowText()).toContain('Le dernier jour est avant le premier.');
      app.type('Début', '2989-03-03');
      app.type('Fin', '2989-03-21');
      await app.settle();
      expect(windowText()).toContain('Qui enseigne, et quand');
      expect(windowText()).toContain('Du 3 au 21 mars');
      await inWindow('Enregistrer');
      expect((await accept('/api/courses/c4')).teachers).toEqual([
        {
          id: 't-2020-09-01',
          teacherId: 'p1',
          startsOn: '2020-09-01',
          endsOn: '2990-08-31',
        },
        { teacherId: 'p3', startsOn: '2989-03-03', endsOn: '2989-03-21' },
      ]);
      await app.answer('/api/groups/g2', SHEET);
      expect(app.text()).toContain('un nouveau code pour Enzo Rey');
    });

    it('keeps those who have finished, without sending them', async () => {
      await openPanel('Modifier Mathématiques');
      expect(windowText()).toContain('A enseigné du 3 au 21 mars');
      expect(() => app.button('Retirer Enzo Rey')).toThrow();
      app.button('Retirer Claire Martin').click();
      await app.settle();
      await inWindow('Enregistrer');
      expect((await accept('/api/courses/c1')).teachers).toEqual([]);
      await app.answer('/api/groups/g2', SHEET);
    });

    it('shows the version of a colleague before anything is lost', async () => {
      await openPanel('Modifier Mathématiques');
      app.type('Durée par semaine', '5');
      await inWindow('Enregistrer');
      await app.refuse('/api/courses/c1', 409, 'E_CHANGED_MEANWHILE');
      await app.answer('/api/courses/c1', {
        ...COURSES[0],
        weeklyMinutes: 240,
        version: 2,
        changedBy: FAURE,
      });
      expect(windowText()).toContain(
        'Cet enseignement a été modifié par Hélène Faure.',
      );
      expect(app.field('Durée par semaine').value).toBe('5');
      expect(() => app.button('Enregistrer')).toThrow();
      await inWindow('Voir la nouvelle version');
      expect(app.field('Durée par semaine').value).toBe('4');
      await inWindow('Enregistrer');
      expect((await accept('/api/courses/c1')).version).toBe(2);
      await app.answer('/api/groups/g2', SHEET);
    });

    it('deletes one that nobody has taught', async () => {
      await openPanel('Choisir un professeur, Physique-chimie');
      await inWindow('Supprimer');
      await inWindow('Supprimer cet enseignement');
      expect(await accept('/api/courses/c2')).toBeNull();
      await app.answer('/api/groups/g2', SHEET);
      expect(app.text()).toContain('L’enseignement est supprimé.');
    });

    it('does not offer to delete one that was taught', async () => {
      await openPanel('Modifier Mathématiques');
      expect(() => app.button('Supprimer')).toThrow();
    });

    it('changes nothing without the right', async () => {
      await openSheet(SHEET, CLAIRE);
      await app.click('Enseignements 3');
      expect(() => app.button('Modifier Mathématiques')).toThrow();
      expect(() => app.button('Créer un enseignement')).toThrow();
    });

    describe('page', () => {
      const ENGLISH = {
        id: 's-en',
        name: 'Anglais',
        shortName: 'Ang',
        colour: 5,
      };
      const place = (id: string, name: string) => ({ id, kind: 'class', name });
      const YEAR_COURSES = [
        course('e1', '', {
          subject: ENGLISH,
          groups: [place('g2', '2de B')],
        }),
        course('e2', '', {
          subject: ENGLISH,
          groups: [place('g1', '2de A')],
          teachers: [teaching(FAURE, '2020-09-01', null)],
        }),
        COURSES[1],
      ];
      const openPage = async (url = '/enseignements') => {
        await signIn(JADE);
        await go(url);
        await app.answer('/api/subjects', [
          { ...ENGLISH, code: null, isActive: true },
          ...SUBJECTS,
        ]);
        await app.answer('/api/years/now/courses', YEAR_COURSES);
      };

      it('shows each subject once, with its classes and its teachers', async () => {
        await openPage();
        expect(app.title()).toBe('Enseignements');
        const english = lines().filter((line) => line.includes('Anglais'));
        expect(english.length).toBe(1);
        expect(english[0]).toContain('2 classes');
        expect(english[0]).toContain('Hélène Faure et Claire Martin');
        const physics = lines().find((line) => line.includes('Physique'));
        expect(physics).toContain('1 enseignement sans professeur');
        expect(lines().find((line) => line.includes('EPS'))).toContain(
          'Aucune classe',
        );
        expect(app.text()).not.toContain('Latin');
      });

      it('finds a subject by its class or its teacher', async () => {
        await openPage();
        await search('faure');
        expect(lines().length).toBe(1);
        await search('2de b');
        expect(lines().length).toBe(2);
        await search('');
        await choose('Professeurs', 'sans');
        expect(lines().length).toBe(1);
      });

      it('opens a subject: who teaches it in each class', async () => {
        await openPage();
        await app.click('Anglais');
        expect(address()).toBe('/enseignements?matiere=s-en');
        expect(app.title()).toBe('Anglais');
        const [first, second] = lines();
        expect(first).toContain('2de A');
        expect(first).toContain('Hélène Faure');
        expect(second).toContain('2de B');
        expect(second).toContain('Claire Martin');
        await app.click('Modifier Anglais, 2de B');
        await fillPanel();
        expect(windowText()).toContain('2de B, année');
      });

      it('adds a class to the subject that is open', async () => {
        await openPage('/enseignements?matiere=s-c3');
        expect(app.text()).toContain('Aucune classe');
        await app.click('Ajouter une classe ou un groupe');
        await fillPanel();
        expect(app.field('Matière').value).toBe('s-c3');
      });

      const HOURS = '/api/years/now/course-hours';
      const openHours = async () => {
        await app.click('Durées par niveau');
        await app.answer('/api/levels', LEVELS);
        await listGroups([
          ...GROUPS,
          group('g7', '1re B', { level: LEVELS[1] }),
        ]);
      };
      const cell = (name: string) =>
        app.element.querySelector<HTMLInputElement>(
          `dialog[open] input[aria-label="${name}"]`,
        );
      const write = async (name: string, value: string) => {
        const field = cell(name)!;
        field.value = value;
        field.dispatchEvent(new Event('input'));
        await app.settle();
      };

      it('sets the hours of a whole level at once', async () => {
        await openPage();
        await openHours();
        expect(cell('Anglais, Seconde')!.value).toBe('3');
        expect(cell('Anglais, Première')).toBeNull();
        expect(cell('Physique-chimie, Seconde')!.value).toBe('');
        await write('Anglais, Seconde', '2,5');
        await inWindow('Enregistrer');
        expect(await accept(HOURS, { changed: 2 })).toEqual({
          hours: [{ subjectId: 's-en', levelId: 'l2', weeklyMinutes: 150 }],
        });
        await app.answer('/api/subjects', SUBJECTS);
        await app.answer('/api/years/now/courses', YEAR_COURSES);
        expect(app.text()).toContain('2 enseignements ont changé.');
      });

      it('sends nothing when nothing is written', async () => {
        await openPage();
        await openHours();
        await inWindow('Enregistrer');
        expect(windowText()).toContain('Vous n’avez changé aucune durée.');
        await write('Anglais, Seconde', 'beaucoup');
        await inWindow('Enregistrer');
        expect(windowText()).toContain('Anglais, Seconde : écrivez la durée');
      });

      it('says when the classes of a level differ', async () => {
        YEAR_COURSES[0].weeklyMinutes = 240;
        await openPage('/enseignements?matiere=s-en');
        await openHours();
        YEAR_COURSES[0].weeklyMinutes = 180;
        expect(cell('Anglais, Seconde')!.value).toBe('');
        expect(cell('Anglais, Seconde')!.placeholder).toBe('Variable');
        expect(cell('Physique-chimie, Seconde')).toBeNull();
      });

      const writeField = async (label: string, value: string) => {
        const field = app.field(label);
        field.value = value;
        field.dispatchEvent(new Event('input'));
        await app.settle();
      };

      it('creates a subject with its name only, then opens it', async () => {
        await openPage();
        await app.click('Créer une matière');
        await inWindow('Créer');
        expect(windowText()).toContain('Donnez un nom.');
        await writeField('Nom de la matière', ' Latin ancien ');
        await inWindow('Créer');
        expect(await accept('/api/subjects', { id: 's-new' })).toEqual({
          name: 'Latin ancien',
        });
        await app.answer('/api/subjects', [
          ...SUBJECTS,
          {
            id: 's-new',
            name: 'Latin ancien',
            shortName: 'Latin ancien',
            colour: 3,
            code: null,
            isActive: true,
          },
        ]);
        await app.answer('/api/years/now/courses', YEAR_COURSES);
        expect(address()).toBe('/enseignements?matiere=s-new');
        expect(app.title()).toBe('Latin ancien');
      });

      it('changes only what is different in a subject', async () => {
        await openPage('/enseignements?matiere=s-en');
        await app.click('Modifier la matière');
        expect(app.field('Nom de la matière').value).toBe('Anglais');
        await writeField('Abréviation', 'ANG');
        app.element
          .querySelector<HTMLElement>('dialog[open] input[value="3"]')!
          .click();
        await app.settle();
        await inWindow('Enregistrer');
        expect(await accept('/api/subjects/s-en')).toEqual({
          shortName: 'ANG',
          colour: 3,
        });
        await app.answer('/api/subjects', SUBJECTS);
        await app.answer('/api/years/now/courses', YEAR_COURSES);
      });

      it('shows the new values in a window opened before they arrive', async () => {
        await openPage('/enseignements?matiere=s-en');
        await app.click('Modifier la matière');
        await writeField('Abréviation', 'ANG');
        await inWindow('Enregistrer');
        await accept('/api/subjects/s-en');
        await app.click('Modifier la matière');
        await writeField('Nom de la matière', 'Anglais renforcé');
        await app.answer('/api/subjects', [
          { ...ENGLISH, shortName: 'ANG', code: null, isActive: true },
          ...SUBJECTS,
        ]);
        await app.answer('/api/years/now/courses', YEAR_COURSES);
        expect(app.field('Abréviation').value).toBe('ANG');
        expect(app.field('Nom de la matière').value).toBe('Anglais renforcé');
        await inWindow('Enregistrer');
        expect(await accept('/api/subjects/s-en')).toEqual({
          name: 'Anglais renforcé',
        });
        await app.answer('/api/subjects', SUBJECTS);
        await app.answer('/api/years/now/courses', YEAR_COURSES);
      });

      it('deletes a subject once it is confirmed', async () => {
        await openPage('/enseignements?matiere=s-c3');
        await app.click('Modifier la matière');
        await inWindow('Supprimer');
        app.http.expectNone('/api/subjects/s-c3');
        await inWindow('Supprimer cette matière');
        await app.refuse('/api/subjects/s-c3', 409, 'E_IN_USE');
        expect(windowText()).toContain('s’en servent encore');
        await inWindow('Supprimer cette matière');
        await accept('/api/subjects/s-c3');
        await app.answer('/api/subjects', SUBJECTS);
        await app.answer('/api/years/now/courses', YEAR_COURSES);
        expect(address()).toBe('/enseignements');
      });

      it('finds again a subject that is no longer in use', async () => {
        await openPage();
        await choose('Professeurs', 'retirees');
        expect(lines().length).toBe(1);
        expect(lines()[0]).toContain('Latin');
        await app.click('Latin');
        expect(app.title()).toBe('Latin');
        expect(app.text()).toContain('n’est plus proposée');
      });

      it('leaves the subjects to those who manage the structure', async () => {
        await signIn({
          ...JADE,
          actions: JADE.actions.filter((one) => one !== 'structure.manage'),
        });
        await go('/enseignements?matiere=s-c3');
        await app.answer('/api/subjects', SUBJECTS);
        await app.answer('/api/years/now/courses', YEAR_COURSES);
        expect(() => app.button('Modifier la matière')).toThrow();
        await go('/enseignements');
        expect(() => app.button('Créer une matière')).toThrow();
      });

      it('chooses the teachers of a subject', async () => {
        await openPage('/enseignements?matiere=s-en');
        const url = '/api/subjects/s-en/teachers';
        const row = { subjects: [], isNew: false, origin: null };
        await app.answer(url, [{ ...FAURE, ...row }]);
        expect(app.text()).toContain('Professeurs de la matière');
        expect(app.text()).toContain('Hélène Faure');
        await app.click('Choisir les professeurs');
        expect(windowText()).toContain('ne donne accès à aucun élève');
        await pick(
          'rey',
          [{ ...ENZO, ...row }],
          'Rey Enzo N’enseigne pas encore cette année',
        );
        app.button('Retirer Hélène Faure').click();
        await app.settle();
        await inWindow('Enregistrer');
        expect(await accept(url)).toEqual({ teacherIds: ['p3'] });
        await app.answer(url, [{ ...ENZO, ...row }]);
        expect(app.text()).toContain('Enzo Rey');
      });

      it('goes back to the subjects when the address names none of them', async () => {
        await openPage('/enseignements?matiere=inconnue');
        expect(app.title()).toBe('Enseignements');
      });
    });

    it('opens from the gaps of the classes', async () => {
      await open('/classes?voir=enseignements');
      await fill();
      await app.click('Choisir un professeur, Physique-chimie');
      await fillPanel();
      expect(windowText()).toContain('Choisir un professeur');
    });

    it('is hidden from a teacher', async () => {
      await signIn(CLAIRE);
      expect(() => app.button('Enseignements')).toThrow();
      await go('/enseignements');
      expect(app.title()).toBe('Accès refusé');
    });
  });

  describe('sheet', () => {
    it('lists the pupils of a class', async () => {
      await openSheet();
      expect(app.title()).toBe('2de B');
      expect(app.text()).toContain(
        'Seconde, 2 élèves, professeur principal : Claire Martin',
      );
      const [lea, noe] = lines();
      expect(lea).toContain('Martin Léa');
      expect(lea).toContain('Espagnol 2de 1');
      expect(noe).toContain('Aucun');
      expect(noe).toContain('11 janvier');
      expect(app.button('Martin Léa').getAttribute('href')).toBe(
        '/personnes/e1',
      );
    });

    it('does not lead a teacher to a refused page', async () => {
      await openSheet(SHEET, CLAIRE);
      expect(() => app.button('Martin Léa')).toThrow();
      expect(lines()[0]).toContain('Martin Léa');
    });

    it('tells who teaches, and when', async () => {
      await openSheet();
      await app.click('Enseignements 3');
      expect(address()).toBe('/classes/g2?onglet=enseignements');
      const [maths, physics, sport] = lines();
      expect(maths).toContain('2 h 30');
      expect(maths).toContain('Claire Martin, toute l’année');
      expect(maths).toContain('Enzo Rey, du 3 au 21 mars');
      expect(physics).toContain('Sans professeur');
      expect(sport).toContain('Claire Martin et Hélène Faure, ensemble');
      expect(sport).toContain('2de A et 2de B');
    });

    it('tells the class of each pupil of a group', async () => {
      const others = [{ id: 'g1', kind: 'class', name: '2de A' }];
      await openSheet({
        ...SHEET,
        kind: 'group',
        name: 'Espagnol 2de 1',
        headTeachers: [],
        pupils: [
          { ...LEA, others },
          { ...NOE, others },
        ],
      });
      expect(app.text()).toContain('Seconde, 2 élèves venus d’une classe');
      expect(app.text()).not.toContain('professeur principal');
      expect(lines()[0]).toContain('2de A');
    });

    it('prints the list', async () => {
      await openSheet();
      await app.click('Imprimer la liste');
      expect(app.page.print).toHaveBeenCalled();
      const sheet = app.element.querySelector('[data-print]')!;
      expect(sheet.textContent).toContain('Martin Léa');
    });

    it('says that a class is gone, and lets the person try again', async () => {
      await signIn(JADE);
      await go('/classes/g2');
      await app.refuse('/api/groups/g2', 404, 'E_GROUP_NOT_FOUND');
      expect(app.text()).toContain('Cette classe n’existe pas');
      await app.click('Réessayer');
      await app.answer('/api/groups/g2', SHEET);
      expect(app.title()).toBe('2de B');
    });

    it('warns about a year that is over', async () => {
      await openSheet({
        ...SHEET,
        year: { id: 'old', name: '2018-2019', state: 'over' },
      });
      expect(app.text()).toContain('L’année 2018–2019 est terminée.');
    });
  });
});
