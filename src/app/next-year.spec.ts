import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import {
  compareClass,
  gatherClasses,
  Target,
} from '@features/next-year/placement';

import { PAUL, TestApp } from './testing';

const JADE = {
  ...PAUL,
  roles: ['management'],
  actions: [
    'structure.view',
    'structure.manage',
    'class.manage',
    'pupil.enrol',
    'course.assign',
    'accounts.issue_codes',
  ],
};
const year = (id: string, first: number, state: string) => ({
  id,
  name: `${first}-${first + 1}`,
  startsOn: `${first}-09-01`,
  endsOn: `${first + 1}-08-31`,
  state,
});
const NOW = year('now', 2026, 'current');
const NEXT = year('next', 2027, 'upcoming');
const COUNTS = {
  classes: 20,
  groups: 12,
  placed: 0,
  toPlace: 600,
  courses: 164,
  coursesWithTeacher: 160,
  accountsToActivate: 0,
  lastLevel: { name: 'Terminale', toPlace: 200 },
};
const HALF = {
  ...COUNTS,
  placed: 350,
  toPlace: 250,
  coursesWithTeacher: 118,
  accountsToActivate: 37,
};
const READY = {
  ...COUNTS,
  placed: 400,
  toPlace: 200,
  coursesWithTeacher: 164,
};
const LEVELS = [
  { id: 'l1', name: 'Seconde' },
  { id: 'l2', name: 'Première' },
  { id: 'l3', name: 'Terminale' },
];
const group = (
  id: string,
  name: string,
  level: number,
  pupils: number,
): Target => ({
  id,
  name,
  kind: 'class',
  level: LEVELS[level],
  pupils,
  headTeachers: [],
  courses: 0,
  coursesWithoutTeacher: 0,
});
const TARGETS = [
  group('a', '1re A', 1, 29),
  group('b', '1re B', 1, 24),
  group('c', '1re C', 1, 26),
];
const pupil = (
  id: string,
  lastName: string,
  former: string | null,
  next: string | null = null,
) => ({
  id,
  firstName: 'Zoé',
  lastName,
  formerClass:
    former === null ? null : { id: former, name: former, levelId: 'l1' },
  nextClass: next === null ? null : { id: next, name: '1re B', levelId: 'l2' },
});
const PUPILS = [
  pupil('p1', 'Aubert', '2de B'),
  pupil('p2', 'Blanc', '2de B', 'b'),
  pupil('p3', 'Caron', '2de A', 'b'),
  pupil('p4', 'Dumas', null),
];

describe('Next year', () => {
  let app: TestApp;

  async function open(url: string, years: object[], account: object = JADE) {
    app = new TestApp();
    await app.answer('/api/auth/session', account);
    await TestBed.inject(Router).navigateByUrl(url);
    await app.answer('/api/years', years);
  }

  const answerCounts = (id: string, counts: object = COUNTS) =>
    app.answer(`/api/years/${id}/preparation`, counts);

  function sent(url: string) {
    const { request } = app.http.expectOne(url);
    return request.body;
  }

  it('creates the year, then copies the classes and the courses', async () => {
    await open('/annee/preparer', [NOW]);
    await answerCounts('now');
    expect(app.field('Nom').value).toBe('2027–2028');
    expect(app.field('Premier jour').value).toBe('2027-09-01');
    expect(app.text()).toContain('20 classes et 12 groupes, vides');
    await app.click('Créer l’année 2027–2028');
    const create = app.http.expectOne(
      ({ url, method }) => url === '/api/years' && method === 'POST',
    );
    expect(create.request.body).toEqual({
      name: '2027-2028',
      startsOn: '2027-09-01',
      endsOn: '2028-08-31',
    });
    create.flush({ success: true, data: { id: 'next' } });
    await app.settle();
    const copy = app.http.expectOne('/api/years/next/copy');
    expect(copy.request.body).toEqual({ fromId: 'now', withCourses: true });
    copy.flush({ success: true, data: { groups: 32, courses: 164 } });
    await app.settle();
    await app.answer('/api/years', [NEXT, NOW]);
    await answerCounts('next');
    expect(app.text()).toContain(
      '32 classes et groupes et 164 enseignements recopiés.',
    );
    expect(TestBed.inject(Location).path()).toContain('annee=next');
  });

  it('says what is left, and that leaving pupils are expected', async () => {
    await open('/annee/preparer', [NEXT, NOW]);
    await answerCounts('next', HALF);
    const text = app.text();
    expect(text).toContain('350 placés, 250 encore à placer');
    expect(text).toContain('200 sont en Terminale cette année.');
    expect(text).toContain('118 sur 164');
    expect(text).toContain('46 n’ont pas encore de professeur.');
    expect(text).not.toContain('Tout est prêt pour la rentrée.');
    expect(app.button('Imprimer les codes').getAttribute('href')).toBe(
      '/personnes?rentree=next',
    );
  });

  it('is ready when only the last level has no class', async () => {
    await open('/annee/preparer', [NEXT, NOW]);
    await answerCounts('next', READY);
    expect(app.text()).toContain('Tout est prêt pour la rentrée.');
    await app.click('Recopier ce qui manque depuis 2026–2027');
    await app.answer('/api/years/next/copy', { groups: 0, courses: 0 });
    expect(app.text()).toContain('Rien à ajouter : tout est déjà recopié.');
  });

  it('places the pupils of a class, and moves those who had one', async () => {
    await open('/annee/preparer/eleves', [NEXT, NOW]);
    await app.answer('/api/years/next/placements', PUPILS);
    await app.answer('/api/years/next/groups', { groups: TARGETS });
    await app.answer('/api/levels', LEVELS);
    expect(app.field('Classe actuelle').value).toBe('2de B');
    expect(app.text()).toContain('Cochez au moins un élève.');
    const all = app.element.querySelector<HTMLInputElement>(
      'main input[type="checkbox"]',
    )!;
    all.click();
    await app.settle();
    const target = app.field('Leur classe de la rentrée');
    target.value = 'a';
    target.dispatchEvent(new Event('change', { bubbles: true }));
    await app.settle();
    expect(app.text()).toContain('en ont entre 24 et 26.');
    expect(app.text()).toContain('Cette classe sera plus remplie.');
    await app.click('Placer 2 élèves en 1re A');
    const enrol = app.http.expectOne('/api/groups/a/pupils');
    expect(enrol.request.body).toEqual({
      pupilIds: ['p1'],
      from: '2027-09-01',
    });
    enrol.flush({ success: true, data: null });
    await app.settle();
    expect(sent('/api/class-changes')).toEqual({
      fromId: 'b',
      toId: 'a',
      pupilIds: ['p2'],
      on: '2027-09-01',
    });
  });

  it('sorts the present classes by level, and new pupils last', () => {
    const classes = gatherClasses(PUPILS, ['l1']);
    expect(classes.map(({ name, toPlace }) => [name, toPlace])).toEqual([
      ['2de A', 0],
      ['2de B', 1],
      ['Nouveaux élèves', 1],
    ]);
  });

  it('warns about a class that becomes much larger than the others', () => {
    const [a, b] = TARGETS;
    expect(compareClass(b, [a, b], 8).isCrowded).toBeFalse();
    expect(compareClass(b, [a, b], 9).isCrowded).toBeTrue();
    expect(compareClass(b, [b], 30).isCrowded).toBeFalse();
  });
});
