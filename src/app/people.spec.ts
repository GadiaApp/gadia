import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router } from '@angular/router';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const CODES = '/api/accounts/codes';
const CLAIRE = {
  ...PAUL,
  login: 'claire.petit',
  firstName: 'Claire',
  roles: ['school_life'],
  actions: ['pupil.identity', 'family_account.manage', 'person.update'],
};
const GROUPS = [{ id: 'g1', kind: 'class', name: '2de A', level: 'Seconde' }];

type Status = 'none' | 'pending' | 'active' | 'disabled';
const person = (id: string, status: Status = 'none') => ({
  id,
  firstName: 'Zoé',
  lastName: `Nom${id}`,
  roles: ['pupil'],
  account: status === 'none' ? null : { login: `zoe.${id}`, status },
  classes: ['2de A'],
  functions: [],
  subjects: [],
  guardians: 2 as number | null,
  children: 0 as number | null,
});
const sheet = (id: string, className = '2de A') => ({
  id,
  firstName: 'Zoé',
  lastName: `Nom${id}`,
  login: `zoe.${id}`,
  code: `CODE-${id}`,
  classes: [className],
});

describe('People', () => {
  let app: TestApp;
  const address = () => TestBed.inject(Location).path();
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const open = async (
    url: string,
    people: object[],
    total = people.length,
    account: object = CLAIRE,
  ) => {
    await app.answer(SESSION, account);
    await go(url);
    await app.answer('/api/groups', GROUPS);
    const request = app.http.expectOne((one) => one.url === '/api/people');
    request.flush({ success: true, data: { total, people } });
    await app.settle();
    return request.request.params;
  };
  const select = async (id: string) => {
    app.element
      .querySelector<HTMLElement>(
        `input[aria-label="Sélectionner Nom${id} Zoé"]`,
      )!
      .click();
    await app.settle();
  };
  const asked = () => {
    const request = app.http.expectOne(CODES);
    return { request, ids: request.request.body.personIds as string[] };
  };
  const create = async () => {
    await app.click('Créer les codes');
    const buttons = app.element.querySelectorAll<HTMLElement>(
      'dialog[open] button',
    );
    [...buttons]
      .find((one) => one.textContent?.trim() === 'Créer les codes')!
      .click();
    await app.settle();
  };

  beforeEach(() => (app = new TestApp()));
  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  describe('rights', () => {
    it('hides the page from a family, and refuses its address', async () => {
      await app.answer(SESSION, PAUL);
      expect(() => app.button('Personnes')).toThrow();
      await go('/personnes');
      expect(app.title()).toBe('Accès refusé');
      expect(address()).toBe('');
    });

    it('closes the page when the right is removed meanwhile', async () => {
      await open('/personnes', [person('1')]);
      await go('/personnes?type=pupil');
      app.http
        .expectOne(({ url }) => url === '/api/people')
        .flush(
          {
            success: false,
            error: { status: 403, code: 'E_RIGHT_MISSING', message: '' },
          },
          { status: 403, statusText: 'Refused' },
        );
      await app.settle();
      await app.answer(SESSION, { ...CLAIRE, actions: ['pupil.identity'] });
      expect(app.title()).toBe('Accès refusé');
      expect(() => app.button('Personnes')).toThrow();
    });
  });

  describe('list', () => {
    it('reads its filters in the address', async () => {
      const params = await open(
        '/personnes?classe=g1&type=guardian&etat=pending&page=2',
        [person('1', 'pending')],
        51,
      );
      expect(params.toString()).toBe(
        'groupId=g1&kind=guardian&status=pending&page=2',
      );
      expect(app.text()).toContain('51 personnes');
      expect(app.text()).toContain('Jamais activé');
    });

    it('tells the class, the function and the links', async () => {
      const teacher = {
        ...person('2'),
        roles: ['teacher', 'guardian'],
        classes: [],
        subjects: ['Latin'],
        guardians: 0,
        children: 1,
      };
      await open('/personnes', [person('1'), teacher]);
      const [pupil, worker] = app.element.querySelectorAll(
        'main tbody tr, main ul[aria-label="Personnes"] > li',
      );
      for (const text of ['Élève', '2de A', '2 responsables'])
        expect(pupil.textContent).toContain(text);
      for (const text of ['Personnel, responsable', 'Latin', '1 enfant'])
        expect(worker.textContent).toContain(text);
    });

    it('leaves out the filters that the API would refuse', async () => {
      const params = await open('/personnes?type=toString&etat=x&page=-3', []);
      expect(params.toString()).toBe('page=1');
      expect(app.text()).toContain('Personne ne correspond');
    });

    it('keeps the name out of the address, and finds it again', async () => {
      await open('/personnes?page=2', [person('1')], 60);
      const search = async (text: string) => {
        const field = app.element.querySelector<HTMLInputElement>(
          'main input[role="searchbox"]',
        )!;
        field.value = text;
        field.dispatchEvent(new Event('input'));
        await new Promise((resolve) => setTimeout(resolve, 300));
        await app.settle();
      };
      await search('no');
      expect(address()).toBe('/personnes');
      await app.answer('/api/people?search=no&page=1', {
        total: 1,
        people: [person('1')],
      });
      await go('/compte');
      app.http.match(() => true);
      await go('/personnes');
      await app.answer('/api/groups', GROUPS);
      await app.answer('/api/people?search=no&page=1', {
        total: 1,
        people: [person('1')],
      });
      expect(
        app.element.querySelector<HTMLInputElement>(
          'main input[role="searchbox"]',
        )!.value,
      ).toBe('no');
      await search('n');
      await app.answer('/api/people?page=1', { total: 0, people: [] });
    });

    it('never offers to choose people who are not those shown', async () => {
      await open('/personnes?type=pupil', [person('1')]);
      await go('/personnes?type=staff');
      await app.cut('/api/people?kind=staff&page=1');
      expect(() => app.button('Choisir la personne')).toThrow();
      expect(app.text()).not.toContain('Nom1');
      await app.click('Réessayer');
      await app.answer('/api/people?kind=staff&page=1', {
        total: 1,
        people: [person('9')],
      });
      expect(app.text()).toContain('Nom9');
    });

    it('goes back to the first page with another filter', async () => {
      await open('/personnes?page=2', [person('1')], 60);
      const field = app.field('Type de personne');
      field.value = 'pupil';
      field.dispatchEvent(new Event('change'));
      await app.settle();
      expect(address()).toBe('/personnes?type=pupil');
      app.http.expectOne('/api/people?kind=pupil&page=1');
    });

    it('never shows a slow answer after a newer one', async () => {
      await open('/personnes', []);
      await go('/personnes?type=pupil');
      const slow = app.http.expectOne('/api/people?kind=pupil&page=1');
      await go('/personnes?type=staff');
      expect(slow.cancelled).toBeTrue();
      await app.answer('/api/people?kind=staff&page=1', {
        total: 1,
        people: [person('9')],
      });
      expect(app.text()).toContain('Nom9');
    });

    it('chooses every page of a class', async () => {
      const first = Array.from({ length: 50 }, (_, i) => person(`a${i}`));
      await open('/personnes?classe=g1', first, 51);
      await app.click('Choisir les 51');
      const url = '/api/people?groupId=g1&page=';
      await app.answer(`${url}1`, { total: 51, people: first });
      await app.answer(`${url}2`, { total: 51, people: [person('b')] });
      expect(app.text()).toContain('51 sélectionnés');
    });
  });

  describe('codes', () => {
    it('says what a code changes, and leaves out the active ones', async () => {
      await open('/personnes', [person('1', 'active'), person('2', 'pending')]);
      await select('1');
      await select('2');
      await app.click('Créer les codes');
      expect(app.text()).toContain('2 codes seront créés');
      expect(app.text()).toContain('Un compte est déjà actif.');
      await app.click('Garder les comptes jamais activés');
      expect(app.text()).not.toContain('déjà actif');
      await create();
      const { request, ids } = asked();
      expect(ids).toEqual(['2']);
      request.flush({ success: true, data: [sheet('2')] });
      await app.settle();
      expect(address()).toBe('/personnes/codes');
      expect(app.text()).toContain('CODE-2');
    });

    it('asks for no code for a disabled account', async () => {
      await open('/personnes', [person('1', 'disabled')]);
      await select('1');
      await create();
      app.http.expectNone(CODES);
    });

    it('sends 200 people at once, and keeps what came before a cut', async () => {
      const people = Array.from({ length: 201 }, (_, i) => person(`${i}`));
      await open('/personnes?classe=g1', people.slice(0, 50), 201);
      await app.click('Choisir les 201');
      for (let page = 1; page <= 5; page++)
        await app.answer(`/api/people?groupId=g1&page=${page}`, {
          total: 201,
          people: people.slice((page - 1) * 50, page * 50),
        });
      await create();
      const { request, ids } = asked();
      expect(ids.length).toBe(200);
      request.flush({ success: true, data: ids.map((id) => sheet(id)) });
      await app.settle();
      await app.cut(CODES);
      expect(app.text()).toContain('Un code manque encore.');
      expect(app.text()).toContain('ont peut-être été créés');
      expect(app.text()).toContain('CODE-0');
      await app.click('Continuer');
      await app.answer(CODES, [sheet('200')]);
      expect(app.text()).toContain('CODE-200');
      expect(app.text()).not.toContain('manque encore');
    });

    it('names who stops the others, and goes on without them', async () => {
      await open('/personnes', [person('1'), person('2')]);
      await select('1');
      await select('2');
      await create();
      asked().request.flush(
        {
          success: false,
          error: {
            status: 403,
            code: 'E_OWN_FAMILY',
            message: '',
            personId: '2',
          },
        },
        { status: 403, statusText: 'Refused' },
      );
      await app.settle();
      expect(app.text()).toContain('Zoé Nom2 bloque la suite.');
      await app.click('Continuer sans cette personne');
      expect(asked().ids).toEqual(['1']);
    });

    it('stays until the sheets are printed, then forgets them', async () => {
      await open('/personnes', [person('1')]);
      await select('1');
      await create();
      await app.answer(CODES, [sheet('1')]);
      await go('/compte');
      expect(address()).toBe('/personnes/codes');
      const isAsked = app.page.confirmLeaving.calls
        .all()
        .some(({ args: [isNeeded] }) => isNeeded());
      expect(isAsked).toBeTrue();
      await app.click('Imprimer');
      expect(app.page.print).toHaveBeenCalledTimes(1);
      await app.click('Les feuilles sont imprimées');
      await app.click('J’ai toutes les feuilles');
      expect(address()).toBe('/personnes');
      await app.answer('/api/groups', GROUPS);
      await app.answer('/api/people?page=1', { total: 0, people: [] });
      await go('/personnes/codes');
      expect(app.text()).toContain('Aucun code à imprimer');
      expect(app.text()).not.toContain('CODE-1');
    });

    it('sorts by class, and lists a class without its codes', async () => {
      await open('/personnes', [person('1'), person('2'), person('3')]);
      for (const id of ['1', '2', '3']) await select(id);
      await create();
      await app.answer(CODES, [
        sheet('1', '10e B'),
        sheet('3', '2de A'),
        sheet('2', '2de A'),
      ]);
      const names = [...app.element.querySelectorAll('.gadia-sheet h2')].map(
        ({ textContent }) => textContent?.trim(),
      );
      expect(names).toEqual(['Zoé Nom2', 'Zoé Nom3', 'Zoé Nom1']);
      app.element
        .querySelectorAll<HTMLElement>('[role=radio], input[type=radio]')[1]
        .click();
      await app.settle();
      expect(app.text()).toContain('zoe.2');
      expect(app.text()).not.toContain('CODE-');
    });
  });
});
