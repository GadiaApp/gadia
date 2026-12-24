import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { initialsOf } from '@shared/school-brand';

import { PAUL, TestApp } from './testing';

const SESSION = '/api/auth/session';
const SCHOOL = { name: 'Lycée Jules-Ferry', logo: '/api/school/logo/1' };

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
    expect(app.text()).toContain('Lycée Jules-Ferry');
    expect(logos()).toBe(0);
    const logo = app.element.querySelector('.gadia-visual img');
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
    expect(mark?.textContent?.trim()).toBe('LJ');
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

  it('leaves the linking words out of the initials', () => {
    expect(initialsOf('Lycée de l’Étoile')).toBe('LÉ');
    expect(initialsOf('Collège')).toBe('C');
  });

  it('names the space after the most useful role', async () => {
    await app.answer(SESSION, { ...PAUL, roles: ['teacher', 'management'] });
    expect(app.title()?.replace(/\s+/g, ' ')).toBe(
      'Tableau de bord – Espace direction',
    );
  });

  it('names no space for somebody without a role', async () => {
    await app.answer(SESSION, { ...PAUL, roles: [] });
    expect(app.title()).toBe('Tableau de bord');
  });

  it('marks the present page in the menu', async () => {
    await app.answer(SESSION, PAUL);
    const current = () =>
      app.element.querySelector('.gadia-column [aria-current=page]');
    expect(current()?.textContent).toContain('Accueil');
    await goTo('/compte');
    expect(current()).toBeNull();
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
