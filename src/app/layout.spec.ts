import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { initialsOf } from '@shared/school-brand';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const SCHOOL = {
  name: 'Lycée Jules-Ferry',
  logo: '/api/school/logo/1',
  canSendMail: false,
};

describe('Layout', () => {
  let app: TestApp;
  const drawer = () =>
    app.element.querySelector<HTMLDialogElement>('dialog.gadia-drawer')!;
  const logos = () => app.element.querySelectorAll('svg[role=img]').length;
  const goTo = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    await app.settle();
  };

  beforeEach(() => (app = new TestApp()));
  afterEach(() => {
    app.http.match(() => true);
    app.element.remove();
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('shows the school before the sign-in', async () => {
    app.school = SCHOOL;
    await app.refuse(SESSION, 401, 'E_SIGNED_OUT');
    expect(app.title()).toBe('Lycée Jules-Ferry');
    expect(logos()).toBe(0);
    const logo = app.element.querySelector('main .ae-school__mark img');
    expect(logo?.getAttribute('src')).toBe('/api/school/logo/1');
  });

  it('shows the application when the school cannot be read', async () => {
    await app.cut('/api/school');
    await app.refuse(SESSION, 401, 'E_SIGNED_OUT');
    expect(app.title()).toBe('Connexion');
    expect(logos()).toBe(1);
  });

  it('reads the school again once the server is back', async () => {
    await app.cut('/api/school');
    await app.cut(SESSION);
    await app.cut('/api');
    await app.cut('/api/health/ready');
    app.school = SCHOOL;
    await app.click('Réessayer');
    await app.refuse(SESSION, 401, 'E_SIGNED_OUT');
    expect(app.text()).toContain('Lycée Jules-Ferry');
  });

  it('shows the initials of a school without a logo', async () => {
    app.school = { ...SCHOOL, logo: null };
    await app.answer(SESSION, PAUL);
    const mark = app.element.querySelector('.gadia-column .ae-school__mark');
    expect(mark?.textContent?.trim()).toBe('JF');
  });

  for (const name of [null, 'Lycée Jules-Ferry'])
    for (const actions of [[], ['structure.view']])
      it(`keeps the menu still when the school arrives: ${name}, ${actions}`, async () => {
        app.school = { ...SCHOOL, name, logo: null };
        const height = () => {
          const column =
            app.element.querySelector<HTMLElement>('.gadia-column')!;
          column.style.display = 'block';
          return column.querySelector('gadia-school-brand')!.clientHeight;
        };
        const session = { ...PAUL, actions };
        app.http.expectOne(SESSION).flush({ success: true, data: session });
        await new Promise((resolve) => setTimeout(resolve, 200));
        const empty = height();
        expect(empty).toBeGreaterThan(0);
        await app.settle();
        expect(app.element.querySelector('.gadia-column')?.textContent).toMatch(
          name ?? 'Accueil',
        );
        expect(height()).toBe(empty);
      });

  it('gives each logo its own gradients', async () => {
    await app.answer(SESSION, PAUL);
    const ids = [...app.element.querySelectorAll('linearGradient')].map(
      ({ id }) => id,
    );
    expect(ids.length).toBeGreaterThan(3);
    expect(new Set(ids).size).toBe(ids.length);
    expect(app.element.querySelector(`[fill="url(#${ids[0]})"]`)).toBeTruthy();
  });

  it('keeps the words that name the school in the initials', () => {
    expect(initialsOf('Lycée Marguerite-Yourcenar')).toBe('MY');
    expect(initialsOf('Lycée polyvalent de l’Étoile')).toBe('É');
    expect(initialsOf('Collège')).toBe('C');
  });

  it('keeps the room of the year until it arrives', async () => {
    const line = () =>
      app.element.querySelector('.gadia-menu .ae-school__sub')?.textContent;
    await app.answer(SESSION, {
      ...PAUL,
      roles: ['management'],
      actions: ['structure.view'],
    });
    expect(line()).toBe('\u00a0');
    await app.answer('/api/years', [
      {
        id: 'now',
        name: '2026-2027',
        startsOn: '2026-09-01',
        endsOn: '2027-08-31',
        state: 'current',
      },
    ]);
    expect(line()).toBe('2026–2027');
  });

  it('marks the present page in the menu', async () => {
    await app.answer(SESSION, PAUL);
    const current = () =>
      app.element.querySelector('.gadia-column [aria-current=page]');
    expect(current()?.textContent).toContain('Accueil');
    await goTo('/compte');
    expect(current()).toBeNull();
  });

  it('names the school above the other pages without a session', async () => {
    app.school = { ...SCHOOL, logo: null };
    await app.refuse(SESSION, 401, 'E_SIGNED_OUT');
    await goTo('/mot-de-passe-oublie');
    expect(app.title()).toBe('Mot de passe oublié');
    expect(app.text()).toContain('Lycée Jules-Ferry');
    const mark = app.element.querySelector('main .ae-school__mark');
    expect(mark?.textContent?.trim()).toBe('JF');
  });

  it('has smaller texts for those who work with lists', async () => {
    const density = () =>
      app.element.querySelector('#content')?.getAttribute('data-density');
    const isWide = matchMedia('(min-width: 48rem)').matches;
    await app.answer(SESSION, { ...PAUL, roles: ['guardian', 'admin'] });
    expect(density()).toBe(isWide ? 'compact' : null);
  });

  it('keeps the usual texts for the families', async () => {
    await app.answer(SESSION, PAUL);
    expect(app.element.querySelector('#content[data-density]')).toBeNull();
  });

  it('keeps the same menu and bar on every page', async () => {
    const isWide = matchMedia('(min-width: 48rem)').matches;
    await app.answer(SESSION, PAUL);
    for (const url of ['/', '/compte']) {
      await goTo(url);
      for (const bar of ['.gadia-column', '.gadia-topbar']) {
        const density = app.element
          .querySelector(bar)!
          .getAttribute('data-density');
        expect(density).toBe(isWide ? 'compact' : null);
      }
    }
  });

  it('sorts the pages of the menu', async () => {
    await app.answer(SESSION, {
      ...PAUL,
      roles: ['admin'],
      actions: ['family_account.manage', 'log.read', 'school.update'],
    });
    const groups = app.element.querySelectorAll('.gadia-column ae-nav-group');
    const texts = [...groups].map((group) =>
      [
        ...group.querySelectorAll('.ae-navgroup__label, .ae-navitem__label'),
      ].map((label) => label.textContent?.trim()),
    );
    expect(texts).toEqual([
      ['Accueil'],
      ['Personnes', 'Personnes'],
      ['Administration', 'Journal', 'Réglages'],
    ]);
  });

  it('opens the menu of a phone, then closes it with a page', async () => {
    await app.answer(SESSION, PAUL);
    await app.click('Ouvrir le menu');
    expect(drawer().open).toBeTrue();
    drawer().querySelector<HTMLElement>('nav a')!.click();
    await app.settle();
    expect(drawer().open).toBeFalse();
  });

  it('closes the menu with a click beside it only', async () => {
    await app.answer(SESSION, PAUL);
    await app.click('Ouvrir le menu');
    drawer().querySelector('nav')!.click();
    expect(drawer().open).toBeTrue();
    drawer().click();
    expect(drawer().open).toBeFalse();
  });

  it('changes the theme', async () => {
    await app.answer(SESSION, PAUL);
    localStorage.clear();
    const name = matchMedia('(prefers-color-scheme: dark)').matches
      ? ['Passer au thème clair', 'light', 'Passer au thème sombre']
      : ['Passer au thème sombre', 'dark', 'Passer au thème clair'];
    await app.click(name[0]);
    expect(document.documentElement.dataset['theme']).toBe(name[1]);
    expect(app.button(name[2])).toBeTruthy();
  });

  it('signs out once from the menu of the person', async () => {
    await app.answer(SESSION, PAUL);
    app.button('Se déconnecter').click();
    await app.click('Se déconnecter');
    await app.answer('/api/auth/logout', null);
    expect(app.page.open).toHaveBeenCalledOnceWith('/connexion');
  });

  it('can sign out again after a cut', async () => {
    await app.answer(SESSION, PAUL);
    await app.click('Se déconnecter');
    await app.cut('/api/auth/logout');
    expect(app.text()).toContain('Vous êtes toujours connecté.');
    await app.click('Se déconnecter');
    await app.answer('/api/auth/logout', null);
    expect(app.page.open).toHaveBeenCalledOnceWith('/connexion');
  });
});
