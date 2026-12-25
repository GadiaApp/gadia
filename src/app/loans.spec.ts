import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { today, yearAfter } from '@shared/dates';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const LOANS = '/api/delegations';
const JADE = {
  ...PAUL,
  firstName: 'Jade',
  lastName: 'Brun',
  roles: ['management'],
  actions: ['pupil.identity'],
  canLend: true,
};
const loan = (id: string, more: object = {}) => ({
  id,
  person: { id: `p-${id}`, firstName: 'Enzo', lastName: `Rey${id}` },
  actions: ['pupil.record'],
  from: '2020-01-01',
  until: '2999-01-08',
  ...more,
});
const LISTS = {
  lendable: ['pupil.identity', 'pupil.guardians'],
  given: [loan('1')],
  received: [loan('2', { from: '2999-01-01' })],
};

describe('Loans', () => {
  let app: TestApp;
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const open = async (lists: object = {}, account: object = JADE) => {
    await app.answer(SESSION, account);
    await go('/prets');
    await app.answer(LOANS, { ...LISTS, ...lists });
  };
  const inWindow = async (name: string) => {
    const buttons = app.element.querySelectorAll<HTMLElement>(
      'dialog[open] button',
    );
    [...buttons].find((one) => one.textContent?.trim() === name)!.click();
    await app.settle();
  };
  const typeSearch = async (text: string) => {
    const field = app.element.querySelector<HTMLInputElement>(
      'dialog[open] input[role="searchbox"]',
    )!;
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 300));
  };
  const search = async (people: object[]) => {
    await typeSearch('rey');
    const asked = app.http.expectOne(({ url }) => url === '/api/colleagues');
    expect(asked.request.params.get('search')).toBe('rey');
    asked.flush({ success: true, data: people });
    await app.settle();
  };

  beforeEach(() => (app = new TestApp()));
  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  it('is only for those who work at the school', async () => {
    await app.answer(SESSION, PAUL);
    expect(() => app.button('Prêts de droits')).toThrow();
    await go('/prets');
    expect(app.title()).toBe('Accès refusé');
  });

  it('shows what is lent on both sides', async () => {
    await open();
    const [given, received] = app.element.querySelectorAll('main section');
    expect(given.textContent).toContain('Enzo Rey1');
    expect(given.textContent).not.toContain('À venir');
    expect(given.textContent).toContain('Voir la date de naissance');
    expect(received.textContent).toContain('Enzo Rey2');
    expect(received.textContent).toContain('À venir');
    expect(received.querySelector('button')).toBeNull();
  });

  it('lends nothing without a right to lend', async () => {
    await open({ lendable: [], given: [], received: [] });
    expect(() => app.button('Prêter des droits')).toThrow();
    expect(app.text()).toContain('Vous ne prêtez aucun droit.');
    expect(app.text()).toContain('Personne ne vous prête de droit.');
  });

  it('lends the chosen rights, after saying what is missing', async () => {
    await open();
    await app.click('Prêter des droits');
    const send = () => inWindow('Prêter');
    await send();
    expect(app.text()).toContain('Choisissez un collègue.');
    await search([{ id: 'enzo', firstName: 'Enzo', lastName: 'Rey' }]);
    await inWindow('Rey Enzo');
    await send();
    expect(app.text()).toContain('Choisissez au moins un droit.');
    app.field('Voir les responsables').click();
    await send();
    expect(app.text()).toContain('Choisissez le premier et le dernier jour.');
    app.type('Dernier jour', '2020-01-01');
    await send();
    expect(app.text()).toContain('Le dernier jour est avant le premier.');
    app.type('Dernier jour', '2999-01-01');
    await send();
    expect(app.text()).toContain('Un prêt dure un an au plus.');
    app.type('Dernier jour', yearAfter(today()));
    await send();
    const sent = app.http.expectOne(LOANS);
    expect(sent.request.body).toEqual({
      borrowerId: 'enzo',
      actions: ['pupil.guardians'],
      from: today(),
      until: yearAfter(today()),
    });
    sent.flush({ success: true, data: { id: '3' } });
    await app.settle();
    await app.answer(LOANS, { ...LISTS, given: [loan('1'), loan('3')] });
    expect(app.text()).toContain('Enzo Rey3');
  });

  it('says when no colleague is found, and keeps a refused form', async () => {
    await open();
    await app.click('Prêter des droits');
    await search([]);
    expect(app.text()).toContain('Aucun nom ne correspond.');
    await typeSearch('');
    await search([{ id: 'enzo', firstName: 'Enzo', lastName: 'Rey' }]);
    await inWindow('Rey Enzo');
    app.field('Voir les responsables').click();
    app.type('Dernier jour', today());
    await inWindow('Prêter');
    await app.refuse(LOANS, 409, 'E_LOAN_EXISTS');
    expect(app.text()).toContain('Vous prêtez déjà un de ces droits');
    expect(app.field('Voir les responsables').checked).toBeTrue();
  });

  it('warns about the second step for a protected role only', async () => {
    const NOTICE = 'votre collègue doit utiliser la double authentification';
    await open();
    await app.click('Prêter des droits');
    expect(app.text()).toContain(NOTICE);
    TestBed.resetTestingModule();
    app.element.remove();
    app = new TestApp();
    await open({}, { ...JADE, roles: ['teacher'] });
    await app.click('Prêter des droits');
    expect(app.text()).not.toContain(NOTICE);
  });

  it('says that the codes already printed still work', async () => {
    const accounts = { ...loan('1'), actions: ['family_account.manage'] };
    await open({ given: [accounts] });
    await app.click('Reprendre les droits prêtés à Enzo Rey1');
    expect(app.text()).toContain('Les codes d’activation déjà créés');
  });

  it('takes the rights back after a confirmation', async () => {
    await open();
    await app.click('Reprendre les droits prêtés à Enzo Rey1');
    app.http.expectNone(`${LOANS}/1`);
    expect(app.text()).not.toContain('codes d’activation');
    await inWindow('Reprendre les droits');
    const sent = app.http.expectOne(`${LOANS}/1`);
    expect(sent.request.method).toBe('DELETE');
    sent.flush({ success: true, data: null });
    await app.settle();
    await app.answer(LOANS, { ...LISTS, given: [] });
    expect(app.text()).toContain('Vous ne prêtez aucun droit.');
  });
});
