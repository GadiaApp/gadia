import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { PAUL, TestApp } from './testing';

const JADE = {
  ...PAUL,
  login: 'jade.brun',
  firstName: 'Jade',
  lastName: 'Brun',
  roles: ['management'],
  actions: ['structure.view', 'import.run', 'family_account.manage'],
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
const SHOWN = {
  id: 'i1',
  yearId: 'now',
  source: 'csv',
  state: 'ready',
  failure: null,
  counts: [] as object[],
  openDoubts: 0,
  fingerprint: 'a'.repeat(64),
  author: { id: 'p1', firstName: 'Jade', lastName: 'Brun' },
  createdAt: '2026-12-24T10:00:00.000Z',
  expiresAt: '2026-12-31T10:00:00.000Z',
  appliedAt: null,
  files: [
    {
      id: 'f1',
      name: 'eleves.csv',
      kind: 'pupils',
      rowCount: 3,
      columns: [],
      fields: [],
      mistake: null,
    },
  ],
  officialFiles: [],
  schoolCode: null,
  isSchoolKnown: false,
  waitingAccesses: [],
  missing: [],
};
const ITEM = {
  id: 'x1',
  reason: null,
  fileId: 'f1',
  line: 87,
  label: 'Lucas Bernard',
};
const DOUBT = {
  ...ITEM,
  key: 'doubt:pupil:f1:87',
  subject: 'pupil',
  action: 'doubt',
  reason: 'NAMESAKE',
  values: {
    birthDate: '2011-09-02',
    className: '2de F',
    choice: null,
    candidates: [
      {
        ref: 'p9',
        name: 'Lucas Bernard',
        birthDate: '2011-03-14',
        isPupil: true,
        wasPupil: true,
        isGuardian: false,
        isTeacher: false,
      },
    ],
  },
};
const CONFLICT = {
  ...ITEM,
  id: 'x2',
  key: 'conflict:p3:phone',
  subject: 'guardian',
  action: 'conflict',
  label: 'Sylvie Colin',
  values: {
    field: 'phone',
    from: '0199000001',
    to: '0199000002',
    choice: 'school',
  },
};
const LINK = {
  ...ITEM,
  id: 'x3',
  key: 'link:p4:p5',
  subject: 'link',
  action: 'add',
  label: 'Karim Haddad',
  values: { pupil: 'Chloé Haddad', proposed: 'full', access: null },
};
const ABSENT = {
  ...ITEM,
  id: 'x4',
  key: 'absent:pupil:p6',
  subject: 'pupil',
  action: 'absent',
  line: null,
  fileId: null,
  label: 'Nathan Dupont',
  values: {
    className: '1re A',
    since: '2020-09-01',
    leftOn: '2021-01-08',
    until: null,
  },
};
const count = (action: string, subject: string, total = 1) => ({
  action,
  subject,
  count: total,
});

const ONE = '/api/imports/i1';

describe('Import review', () => {
  let app: TestApp;
  const open = async (found: object) => {
    await app.answer('/api/auth/session', JADE);
    await app.answer('/api/years', YEARS);
    app.http.match('/api/staff/alerts');
    await TestBed.inject(Router).navigateByUrl('/classes/importer/i1');
    await app.settle();
    await app.answer(ONE, { ...SHOWN, ...found });
  };
  const list = async (filters: string, ...items: object[]) => {
    app.http
      .expectOne((one) => one.urlWithParams === `${ONE}/items?${filters}`)
      .flush({ success: true, data: { total: items.length, items } });
    await app.settle();
  };
  const listAgain = (...items: object[]) => {
    for (const one of app.http.match(({ url }) => url === `${ONE}/items`))
      one.flush({ success: true, data: { total: items.length, items } });
    return app.settle();
  };
  const sent = (method: string, url: string) =>
    app.http.expectOne((one) => one.method === method && one.url === url);
  const wait = (time: number) =>
    new Promise((resolve) => setTimeout(resolve, time));
  const pick = async (name: string) => {
    const label = [...app.element.querySelectorAll('label')].find((one) =>
      one.textContent?.trim().startsWith(name),
    )!;
    (label.control as HTMLInputElement).click();
    await app.settle();
  };
  /** The answers are sent together, then the new preview is read */
  const recheck = async (found: object, ...items: object[]) => {
    await wait(700);
    await app.answer(`${ONE}/state`, { state: 'ready', failure: null });
    await app.answer(ONE, { ...SHOWN, fingerprint: 'b'.repeat(64), ...found });
    await listAgain(...items);
  };
  const isDisabled = (name: string) =>
    (app.button(name) as HTMLButtonElement).disabled;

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

  it('waits for a decision about somebody who looks the same', async () => {
    const counts = [count('doubt', 'pupil'), count('add', 'pupil', 2)];
    await open({ counts, openDoubts: 1 });
    await list('action=doubt&page=1', DOUBT);
    expect(app.text()).toContain('Rien n’est encore enregistré.');
    expect(app.text()).toContain('Lucas Bernard : est-ce la même personne');
    expect(app.text()).toContain('14 mars 2011');
    expect(app.text()).toContain('2 septembre 2011');
    expect(app.text()).toContain('Ligne 87 de eleves.csv');
    expect(isDisabled('Appliquer 2 modifications')).toBeTrue();

    await pick('Même personne');
    await wait(900);
    const save = sent('PUT', `${ONE}/decisions`);
    expect(save.request.body).toEqual({
      decisions: [{ key: DOUBT.key, choice: 'p9' }],
    });
    save.flush({ success: true, data: null });
    await app.settle();
    expect(isDisabled('Appliquer 2 modifications')).toBeTrue();
    const decided = { ...DOUBT, values: { ...DOUBT.values, choice: 'p9' } };
    await recheck({ counts }, decided);
    expect(app.text()).toContain('Réglé');
    expect(isDisabled('Appliquer 2 modifications')).toBeFalse();
  });

  it('sends the answers given meanwhile afterwards', async () => {
    await open({ counts: [count('conflict', 'guardian')] });
    await list('action=conflict&page=1', CONFLICT);
    expect(app.text()).toContain('Sylvie Colin, téléphone');
    await pick('Prendre celle du fichier : 0199000002');
    await wait(900);
    const first = sent('PUT', `${ONE}/decisions`);
    await pick('Garder celle de Gadia : 0199000001');
    first.flush({ success: true, data: null });
    await app.settle();
    const taken = {
      ...CONFLICT,
      values: { ...CONFLICT.values, choice: 'file' },
    };
    await recheck({ counts: [count('conflict', 'guardian')] }, taken);
    await wait(900);
    const second = sent('PUT', `${ONE}/decisions`);
    expect(second.request.body.decisions).toEqual([
      { key: CONFLICT.key, choice: 'school' },
    ]);
    second.flush({ success: true, data: null });
    await app.settle();
    await recheck({ counts: [count('conflict', 'guardian')] }, CONFLICT);
  });

  it('confirms the accesses of one level together', async () => {
    const waitingAccesses = [
      { proposed: 'full', count: 60 },
      { proposed: null, count: 4 },
    ];
    await open({ counts: [count('add', 'link', 64)], waitingAccesses });
    await list('action=add&subject=link&page=1', LINK);
    expect(app.text()).toContain('64 niveaux d’accès non confirmés');
    expect(app.field('Niveau d’accès de Karim Haddad').value).toBe('');
    await app.click('Confirmer « Accès complet » pour 60 responsables');
    const save = sent('PUT', `${ONE}/decisions`);
    expect(save.request.body).toEqual({ acceptAccess: 'full' });
    save.flush({ success: true, data: null });
    await app.settle();
    const full = { ...LINK, values: { ...LINK.values, access: 'full' } };
    await recheck({ counts: [count('add', 'link', 64)] }, full);
    expect(app.field('Niveau d’accès de Karim Haddad').value).toBe('full');
    expect(app.text()).not.toContain('non confirmé');
  });

  it('ends the schooling of a pupil who is no longer in the file', async () => {
    const day = () =>
      app.element.querySelector<HTMLInputElement>(
        '[aria-label="Dernier jour de Nathan Dupont"]',
      )?.value;
    await open({ counts: [count('absent', 'pupil')] });
    await list('action=absent&page=1', ABSENT);
    expect(app.text()).toContain('1 élève absent du fichier');
    await pick('Fin de scolarité');
    await wait(900);
    const save = sent('PUT', `${ONE}/decisions`);
    expect(save.request.body.decisions).toEqual([
      { key: ABSENT.key, choice: '2021-01-08' },
    ]);
    save.flush({ success: true, data: null });
    await app.settle();
    const gone = {
      ...ABSENT,
      values: { ...ABSENT.values, until: '2021-01-08' },
    };
    await recheck({ counts: [count('absent', 'pupil')] }, gone);
    expect(day()).toBe('2021-01-08');
  });

  it('folds a long list of absent pupils', async () => {
    await open({ counts: [count('absent', 'pupil', 12)] });
    const absents = Array.from({ length: 12 }, (_, index) => ({
      ...ABSENT,
      key: `absent:pupil:p${index}`,
      label: `Nathan ${index}`,
    }));
    await list('action=absent&page=1', ...absents);
    const rows = () => app.element.querySelectorAll('.gadia-rows > li').length;
    expect(rows()).toBe(5);
    await app.click('Voir les 12 élèves');
    expect(rows()).toBe(12);
  });

  it('explains the errors, and shows the changes when asked', async () => {
    await open({
      counts: [count('error', 'pupil'), count('change', 'pupil')],
    });
    await list('action=error&page=1', {
      ...ITEM,
      key: 'e',
      subject: 'pupil',
      action: 'error',
      reason: 'CLASS_UNKNOWN',
      values: { value: '2ndeH' },
    });
    expect(app.text()).toContain('La classe « 2ndeH » n’existe pas');
    const details = app.element.querySelector('details')!;
    details.open = true;
    await app.settle();
    await list('action=change&subject=pupil&page=1', {
      ...ITEM,
      key: 'c',
      subject: 'pupil',
      action: 'change',
      values: { changes: [{ field: 'className', from: '2de A', to: '2de B' }] },
    });
    expect(app.text()).toContain('Classe : 2de A, puis 2de B');
  });

  it('compares again when a colleague asked for the preview', async () => {
    await open({ counts: [count('doubt', 'pupil')], openDoubts: 1 });
    await app.http
      .expectOne((one) => one.url === `${ONE}/items`)
      .flush(
        {
          success: false,
          error: {
            status: 403,
            code: 'E_PREVIEW_OF_COLLEAGUE',
            message: '',
            fields: [],
          },
        },
        { status: 403, statusText: 'Refused' },
      );
    await app.settle();
    expect(app.text()).toContain('Cet aperçu est celui d’un collègue');
    await app.click('Comparer de nouveau');
    sent('POST', `${ONE}/check`).flush({ success: true, data: null });
    await app.settle();
    await app.answer(ONE, { ...SHOWN, state: 'checking' });
    expect(app.text()).toContain('Gadia compare vos fichiers');
  });

  it('asks for the code of the school the first time', async () => {
    await open({
      source: 'official',
      schoolCode: '0699999Z',
      counts: [count('add', 'pupil', 2)],
    });
    expect(app.text()).toContain('0699999Z');
    expect(isDisabled('Appliquer 2 modifications')).toBeTrue();
    app.type('Code de votre établissement', '0699999z');
    await app.settle();
    await app.click('Appliquer 2 modifications');
    const apply = sent('POST', `${ONE}/apply`);
    expect(apply.request.body).toEqual({
      fingerprint: SHOWN.fingerprint,
      schoolCode: '0699999z',
    });
    apply.flush({ success: true, data: null });
    await app.settle();
    await app.answer(ONE, { ...SHOWN, state: 'applying' });
    expect(app.text()).toContain('Application en cours');
    await wait(2100);
    await app.answer(`${ONE}/state`, { state: 'applied', failure: null });
    await app.answer(ONE, {
      ...SHOWN,
      state: 'applied',
      counts: [count('add', 'pupil', 2), count('error', 'pupil')],
    });
    expect(app.text()).toContain('L’import est terminé');
    expect(app.text()).toContain('2 modifications sont enregistrées');
    expect(app.text()).toContain('1 ligne en erreur laissée de côté');
    const print = app.button('Imprimer les codes des nouveaux comptes');
    expect(print.getAttribute('href')).toBe('/personnes?etat=pending');
  });

  it('says that nothing was written, then shows the preview again', async () => {
    await open({ failure: 'APPLY_FAILED', counts: [count('add', 'pupil')] });
    expect(app.text()).toContain('Rien n’a été modifié.');
    await app.click('Revenir à la vérification');
    expect(app.text()).toContain('Rien n’est encore enregistré.');
  });

  it('shows the preview that replaces a former one', async () => {
    await open({ counts: [count('add', 'pupil')] });
    await app.click('Appliquer 1 modification');
    await app.refuse(`${ONE}/apply`, 409, 'E_PREVIEW_CHANGED');
    await app.answer(ONE, { ...SHOWN, failure: 'SCHOOL_CHANGED' });
    expect(app.text()).toContain('L’établissement a changé');
  });
});

describe('Import button', () => {
  it('leads from the classes to the import', async () => {
    const app = new TestApp();
    await app.answer('/api/auth/session', JADE);
    await app.answer('/api/years', YEARS);
    app.http.match(() => true);
    await TestBed.inject(Router).navigateByUrl('/classes');
    await app.settle();
    app.http.match(() => true);
    expect(app.button('Importer').getAttribute('href')).toBe(
      '/classes/importer?annee=now',
    );
    app.element.remove();
  });
});
