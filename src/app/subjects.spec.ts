import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { freeColour, shorten } from '@features/subjects/subject-list';

import { PAUL, TestApp } from './testing';

const JADE = {
  ...PAUL,
  roles: ['management'],
  actions: ['structure.view', 'structure.manage', 'class.manage', 'import.run'],
};
const KARIM = {
  ...PAUL,
  roles: ['admin'],
  actions: ['structure.view', 'structure.manage'],
};
const YEAR = {
  id: 'now',
  name: '2026-2027',
  startsOn: '2026-09-01',
  endsOn: '2027-07-03',
  state: 'current',
};
const subject = (
  id: string,
  name: string,
  colour: number,
  more: object = {},
) => ({
  id,
  name,
  shortName: name.slice(0, 4).toUpperCase(),
  code: null,
  colour,
  isActive: true,
  ...more,
});
const SUBJECTS = [
  subject('en', 'Anglais', 1),
  subject('la', 'Latin', 2, { isActive: false }),
  subject('ph', 'Physique-chimie', 3),
  subject('th', 'Théâtre', 3),
];
const course = (
  id: string,
  subjectId: string,
  groupId: string,
  weeklyMinutes: number | null = 180,
) => ({
  id,
  subject: { id: subjectId, name: '', shortName: '', colour: 1 },
  groups: [{ id: groupId, kind: 'class', name: groupId }],
  weeklyMinutes,
  teachers: [],
});
const COURSES = [
  course('c1', 'en', 'g1'),
  course('c2', 'en', 'g2'),
  course('c3', 'en', 'g3'),
  course('c4', 'ph', 'g1', null),
];
const teacher = (
  id: string,
  firstName: string,
  lastName: string,
  subjectIds: string[],
) => ({
  id,
  firstName,
  lastName,
  subjects: [],
  isNew: false,
  origin: null,
  subjectIds,
});
const TEACHERS = [
  teacher('p1', 'Claire', 'Martin', ['en']),
  teacher('p2', 'Enzo', 'Rey', ['en']),
];
const LEVELS = [
  { id: 'l1', name: 'Seconde', position: 1 },
  { id: 'l2', name: 'Première', position: 2 },
];
const GROUPS = {
  groups: [
    { id: 'g1', level: LEVELS[0] },
    { id: 'g2', level: LEVELS[0] },
    { id: 'g3', level: LEVELS[1] },
  ],
};

describe('Subjects', () => {
  let app: TestApp;

  async function answerAll(subjects: object[] = SUBJECTS) {
    await app.answer('/api/subjects', subjects);
    await app.answer('/api/years/now/courses', COURSES);
    await app.answer('/api/subject-teachers', TEACHERS);
  }

  async function open(subjects: object[] = SUBJECTS) {
    app = new TestApp();
    await app.answer('/api/auth/session', JADE);
    await app.answer('/api/years', [YEAR]);
    await TestBed.inject(Router).navigateByUrl('/matieres');
    await app.settle();
    await answerAll(subjects);
  }

  async function edit(name: string) {
    [...app.element.querySelectorAll<HTMLElement>('main button')]
      .find(
        (one) =>
          one.getAttribute('aria-label') === `Modifier ${name}` ||
          one.querySelector('.ae-strong')?.textContent?.trim() === name,
      )!
      .click();
    await app.settle();
  }

  async function answerLevels() {
    await app.answer('/api/levels', LEVELS);
    await app.answer('/api/years/now/groups', GROUPS);
  }

  async function search(text: string) {
    const field = app.element.querySelector<HTMLInputElement>('search input')!;
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await app.settle();
  }

  async function choose(label: string, value: string) {
    const field = app.field(label);
    field.value = value;
    field.dispatchEvent(new Event('change'));
    await app.settle();
  }

  async function accept(url: string, data: unknown = null) {
    const call = app.http.expectOne(({ url: asked }) => asked === url);
    call.flush({ success: true, data });
    await app.settle();
    return call.request.body;
  }

  const drawer = () =>
    (app.element.querySelector('dialog[open]')?.textContent ?? '').replace(
      /\s+/g,
      ' ',
    );

  it('shows each subject once, with those who can teach it', async () => {
    await open();
    expect(app.title()).toBe('Matières');
    expect(app.text()).toContain('3 matières utilisées, 1 hors service');
    expect(app.text()).toContain('Claire Martin, Enzo Rey');
    expect(app.text()).toContain('Physique-chimie : aucun professeur');
    expect(app.text()).not.toContain('Théâtre : aucun professeur');
  });

  it('finds a subject by its teacher or its state', async () => {
    await open();
    await search('rey');
    expect(app.text()).not.toContain('Latin');
    expect(app.text()).toContain('Anglais');
    await search('zzz');
    expect(app.text()).toContain('Aucune matière trouvée');
    await app.click('Effacer la recherche et les filtres');
    await choose('État', 'closed');
    expect(app.text()).toContain('Latin');
    expect(app.text()).not.toContain('Anglais');
  });

  it('creates a subject with its teachers, in a colour nobody has', async () => {
    await open();
    await app.click('Créer une matière');
    expect(drawer()).toContain('Couleur : Bleu');
    expect(drawer()).toContain('Donnez un nom à la matière.');
    app.type('Nom', ' Espagnol ');
    await app.settle();
    await app.click('Ajouter un professeur');
    const field = app.element.querySelector<HTMLInputElement>(
      'dialog[open] input[role="searchbox"]',
    )!;
    field.value = 'martin';
    field.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    app.http
      .expectOne(({ url }) => url === '/api/teachers')
      .flush({ success: true, data: [TEACHERS[0]] });
    await app.settle();
    [...app.element.querySelectorAll<HTMLElement>('.gadia-choice')][0].click();
    await app.settle();
    await app.click('Créer la matière');
    expect(await accept('/api/subjects', { id: 'es' })).toEqual({
      name: 'Espagnol',
      colour: 4,
    });
    await app.refuse('/api/subjects/es/teachers', 422, 'E_TEACHER_REFUSED');
    app.type('Nom', 'Espagnol LV2');
    await app.settle();
    await app.click('Créer la matière');
    expect(await accept('/api/subjects/es')).toEqual({
      name: 'Espagnol LV2',
      colour: 4,
    });
    expect(await accept('/api/subjects/es/teachers')).toEqual({
      teacherIds: ['p1'],
    });
    await answerAll();
    expect(app.text()).toContain('Espagnol LV2 est créée.');
  });

  it('leads to the subject that already has the name', async () => {
    await open();
    await app.click('Créer une matière');
    app.type('Nom', 'theatre');
    await app.settle();
    expect(drawer()).toContain('« Théâtre » existe déjà.');
    expect(app.button('Créer la matière').matches(':disabled')).toBeTrue();
    await app.click('Ouvrir cette matière');
    expect(app.field('Nom').value).toBe('Théâtre');
    expect(drawer()).toContain('0 enseignement en 2026–2027');
  });

  it('says how many courses change before it changes them', async () => {
    await open();
    await edit('Anglais');
    await answerLevels();
    expect(app.field('Seconde').value).toBe('180');
    await choose('Seconde', '150');
    expect(drawer()).toContain('2 enseignements vont changer.');
    expect(drawer()).toContain('2 en Seconde, de 3 h à 2 h 30.');
    await choose('Seconde', '180');
    expect(drawer()).not.toContain('changer.');
    await choose('Seconde', '');
    await app.click('Enregistrer et changer 2 enseignements');
    expect(await accept('/api/years/now/course-hours', { changed: 2 })).toEqual(
      { hours: [{ subjectId: 'en', levelId: 'l1', weeklyMinutes: null }] },
    );
    await answerAll();
    expect(app.text()).toContain('Anglais est enregistrée.');
  });

  it('shows what was just saved, even opened again at once', async () => {
    await open();
    await edit('Théâtre');
    app.type('Nom court', 'THE');
    await app.settle();
    await app.click('Enregistrer');
    await accept('/api/subjects/th');
    await edit('Théâtre');
    await answerAll(
      SUBJECTS.map((one) =>
        one.id === 'th' ? { ...one, shortName: 'THE' } : one,
      ),
    );
    expect(app.field('Nom court').value).toBe('THE');
  });

  it('takes a used subject out of service, and never offers to delete it', async () => {
    await open();
    await edit('Anglais');
    await answerLevels();
    expect(drawer()).toContain('elle ne peut pas être supprimée');
    expect(() => app.button('Supprimer cette matière')).toThrow();
    await app.click('Mettre hors service');
    expect(drawer()).toContain('Ses 3 enseignements actuels continuent.');
    app.http.expectNone('/api/subjects/en');
    await app.click('Mettre hors service');
    expect(await accept('/api/subjects/en')).toEqual({ isActive: false });
    await answerAll();
    await edit('Latin');
    await app.click('Remettre en service');
    expect(await accept('/api/subjects/la')).toEqual({ isActive: true });
  });

  it('deletes a subject once it is confirmed', async () => {
    await open();
    await edit('Théâtre');
    await app.click('Supprimer cette matière');
    app.http.expectNone('/api/subjects/th');
    await app.click('Supprimer');
    await app.refuse('/api/subjects/th', 409, 'E_IN_USE');
    expect(drawer()).toContain('Mettez-la plutôt hors service.');
    await app.click('Supprimer cette matière');
    await app.click('Supprimer');
    await accept('/api/subjects/th');
    await answerAll();
    expect(app.text()).toContain('Théâtre est supprimée.');
  });

  it('shows an administrator the subjects without their teachers', async () => {
    app = new TestApp();
    await app.answer('/api/auth/session', KARIM);
    await app.answer('/api/years', [YEAR]);
    await TestBed.inject(Router).navigateByUrl('/matieres');
    await app.settle();
    await app.answer('/api/subjects', SUBJECTS);
    expect(app.text()).not.toContain('Aucun professeur');
    expect(app.text()).not.toContain('À compléter');
    await edit('Anglais');
    expect(drawer()).toContain('Nom court');
    expect(drawer()).not.toContain('Professeurs');
  });

  it('offers to import when there is no subject', async () => {
    await open([]);
    expect(app.text()).toContain('Un import depuis STS-Web');
    expect(app.text()).toContain('Importer');
  });

  it('shortens a long list of teachers', () => {
    expect(shorten(['A', 'B', 'C'])).toBe('A et 2 autres');
    expect(shorten(['A', 'B'])).toBe('A, B');
    expect(freeColour([])).toBe(1);
  });
});
