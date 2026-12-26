import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router } from '@angular/router';

import { Access, describeAccess } from '@features/logs/log-sentences';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const SECURITY = '/api/logs/security';
const ACCESSES = '/api/logs/accesses';
const JADE = {
  ...PAUL,
  firstName: 'Jade',
  roles: ['management'],
  actions: ['family_account.manage', 'log.read'],
};
const LEA = { id: 'lea', firstName: 'Léa', lastName: 'Martin' };
const event = (id: string, more: object = {}) => ({
  id,
  kind: 'signed_in',
  detail: null,
  person: { ...LEA, firstName: `Léa${id}` },
  actor: null,
  address: '10.0.0.1',
  userAgent: null,
  createdAt: '2026-12-24T10:00:00.000Z',
  ...more,
});
const access = (id: string, more: object = {}) => ({
  id,
  action: 'pupil.record',
  person: LEA,
  lentBy: null,
  targetKind: 'pupil',
  targetPerson: LEA,
  targetGroup: null,
  isRefused: false,
  isChange: false,
  createdAt: '2026-12-24T10:00:00.000Z',
  ...more,
});

describe('Log sentences', () => {
  it('names the imports', () => {
    const line = (more: object) =>
      describeAccess(
        access('1', {
          action: 'import.run',
          targetKind: 'import',
          targetPerson: null,
          ...more,
        }) as Access,
      );
    expect(line({ isChange: true })).toBe(
      'Léa Martin a modifié un import de fichiers',
    );
  });
});

describe('Logs', () => {
  let app: TestApp;
  const address = () => decodeURIComponent(TestBed.inject(Location).path());
  const go = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };
  const reply = async (url: string, data: object) => {
    const sent = app.http.expectOne((one) => one.url === url);
    sent.flush({ success: true, data });
    await app.settle();
    const { params } = sent.request;
    return Object.fromEntries(
      params.keys().map((key) => [key, params.get(key)]),
    );
  };
  const enter = async (url: string, account: object = JADE) => {
    await app.answer(SESSION, account);
    await app.answer('/api/staff/alerts', []);
    await go(url);
  };
  const lines = () => [
    ...app.element.querySelectorAll('main tbody tr, [data-lines] > li'),
  ];
  const choose = async (label: string, value: string) => {
    const field = app.field(label);
    field.value = value;
    field.dispatchEvent(new Event('change'));
    await app.settle();
  };

  beforeEach(() => (app = new TestApp()));
  afterEach(() => {
    app.http.verify();
    app.element.remove();
    localStorage.clear();
  });

  it('is refused to a family', async () => {
    await app.answer(SESSION, PAUL);
    await go('/journal');
    expect(app.title()).toBe('Accès refusé');
  });

  it('reads the filters in the address, and ignores the wrong ones', async () => {
    await enter(
      '/journal?personne=lea&du=2026-12-01&au=nothing&evenement=toString',
    );
    const asked = await reply(SECURITY, { events: [event('1')], next: null });
    expect(asked).toEqual({ personId: 'lea', from: '2026-12-01' });
    expect(app.text()).toContain('Connexion de Léa1 Martin');
  });

  it('writes the filters in the address', async () => {
    await enter('/journal');
    await reply(SECURITY, { events: [], next: null });
    expect(app.text()).toContain('Rien ne correspond à ces filtres.');
    await choose('Événement', 'mfa_removed');
    expect(await reply(SECURITY, { events: [], next: null })).toEqual({
      kind: 'mfa_removed',
    });
    await choose('Au', '2026-12-24');
    expect(await reply(SECURITY, { events: [], next: null })).toEqual({
      kind: 'mfa_removed',
      until: '2026-12-24',
    });
    expect(address()).toBe('/journal?evenement=mfa_removed&au=2026-12-24');
  });

  it('changes of log, and keeps the dates only', async () => {
    await enter('/journal?du=2026-12-01&evenement=mfa_removed');
    await reply(SECURITY, { events: [event('1')], next: null });
    await app.click('Consultations');
    expect(lines().length).toBe(0);
    const asked = await reply(ACCESSES, {
      accesses: [access('1'), access('2', { isRefused: true })],
      next: null,
    });
    expect(asked).toEqual({ from: '2026-12-01' });
    expect(lines()[0].textContent).toContain('Consultation');
    expect(lines()[1].textContent).toContain('Refus');
    expect(address()).toBe('/journal?du=2026-12-01&onglet=consultations');
    await choose('Droit utilisé', 'person.update');
    expect(await reply(ACCESSES, { accesses: [], next: null })).toEqual({
      from: '2026-12-01',
      action: 'person.update',
    });
  });

  it('adds what follows, and moves the focus to it', async () => {
    await enter('/journal');
    await reply(SECURITY, { events: [event('1'), event('2')], next: '2' });
    await app.click('Voir la suite');
    const asked = await reply(SECURITY, { events: [event('3')], next: null });
    expect(asked).toEqual({ before: '2' });
    expect(lines().length).toBe(3);
    expect(document.activeElement).toBe(lines()[2]);
    expect(() => app.button('Voir la suite')).toThrow();
  });

  it('asks again for the part that was cut', async () => {
    await enter('/journal');
    await reply(SECURITY, { events: [event('1')], next: '1' });
    await app.click('Voir la suite');
    app.http
      .expectOne((one) => one.url === SECURITY)
      .error(new ProgressEvent('error'));
    await app.settle();
    expect(lines().length).toBe(1);
    await app.click('Réessayer');
    const asked = await reply(SECURITY, { events: [event('2')], next: null });
    expect(asked).toEqual({ before: '1' });
    expect(lines().length).toBe(2);
  });

  it('chooses a person by name, then forgets them', async () => {
    await enter('/journal');
    await reply(SECURITY, { events: [], next: null });
    await app.click('Choisir une personne');
    const field = app.element.querySelector<HTMLInputElement>(
      'dialog[open] input[role="searchbox"]',
    )!;
    field.value = 'martin';
    field.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    await reply('/api/people', { total: 1, people: [{ ...LEA, roles: [] }] });
    await app.click('Martin Léa');
    expect(await reply(SECURITY, { events: [], next: null })).toEqual({
      personId: 'lea',
    });
    await app.click('Ne plus filtrer sur Léa Martin');
    expect(await reply(SECURITY, { events: [], next: null })).toEqual({});
  });

  it('does not search people without the right to see them', async () => {
    await enter('/journal', { ...JADE, actions: ['log.read'] });
    await reply(SECURITY, { events: [], next: null });
    expect(() => app.button('Choisir une personne')).toThrow();
  });
});
