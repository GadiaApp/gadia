import { Browser, Page } from '@playwright/test';

import {
  activeLogin,
  checkScreen,
  expect,
  PASSWORD,
  setUpSecondStep,
  signIn,
  signOut,
  test,
} from './school';

const CODE = 'Code à 6 chiffres';

const openOther = async (browser: Browser, baseURL?: string) =>
  (await browser.newContext({ baseURL })).newPage();

async function openPerson(page: Page, search: string, name: string) {
  await page.goto('/personnes');
  const found = page.waitForResponse(/people\?search=/);
  await page.getByLabel('Rechercher par nom').fill(search);
  await found;
  await page.getByRole('link', { name, exact: true }).first().click();
}

test('opens the account of a mother, then again after a lost phone', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  await page.goto('/connexion');
  await signIn(page, await activeLogin(request, 'louise.boyer'));
  await setUpSecondStep(page);
  await expect(page.getByRole('heading', { name: 'Vos accès' })).toBeVisible();
  await openPerson(page, 'aubert', 'Aubert Zoé');
  await page.getByRole('button', { name: 'Créer un nouveau code' }).click();
  await page.getByRole('button', { name: 'Créer le code' }).click();
  const printed = page.locator('gadia-code-sheet code');
  await expect(printed).toHaveCount(2);
  const [login, code] = await printed.allTextContents();
  await page
    .getByRole('button', {
      name: /^(Les feuilles sont|La feuille est) imprimée/,
    })
    .click();
  await page.getByRole('button', { name: /^J’ai / }).click();

  const mother = await openOther(browser, baseURL);
  await mother.goto('/activation');
  await mother.getByLabel('Identifiant').fill(login);
  await mother.getByLabel('Code').fill(code);
  await mother.getByRole('button', { name: 'Vérifier le code' }).click();
  await mother.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await mother.getByRole('button', { name: 'Activer mon compte' }).click();
  const welcome = mother.getByRole('heading', { name: 'Vos accès' });
  await expect(welcome).toBeVisible();
  for (const name of ['Personnes', 'Personnel', 'Prêts de droits', 'Journal'])
    await expect(mother.getByText(name, { exact: true })).toHaveCount(0);

  await mother.goto('/compte');
  await mother
    .getByRole('link', { name: 'Activer la double authentification' })
    .click();
  await setUpSecondStep(mother);
  await expect(mother.getByText('Activée', { exact: true })).toBeVisible();
  await signOut(mother);
  await signIn(mother, login);
  await expect(mother.getByLabel(CODE)).toBeVisible();

  await openPerson(page, 'aubert', 'Aubert Zoé');
  await page
    .getByRole('button', { name: 'Retirer la double authentification' })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Retirer', exact: true })
    .click();
  await expect(
    page.getByText('Double authentification retirée.'),
  ).toBeVisible();

  await mother.goto('/connexion');
  await signIn(mother, login);
  await expect(welcome).toBeVisible();
  await mother.context().close();
});

test('stops the codes made with a loan that is taken back', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const window = page.getByRole('dialog');
  await page.goto('/prets');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await page.getByRole('button', { name: 'Prêter des droits' }).click();
  await window.getByLabel('Rechercher un collègue').fill('martin claire');
  await window.getByRole('button', { name: /^Martin Claire/ }).click();
  await expect(window.getByRole('button', { name: 'Changer' })).toBeFocused();
  await window.getByLabel(/codes d’activation|comptes/).press('Space');
  const firstDay = await window.getByLabel('Premier jour').inputValue();
  await window.getByLabel('Dernier jour').fill(firstDay);
  await window.getByRole('button', { name: 'Prêter', exact: true }).click();
  await expect(window).toBeHidden();

  const teacher = await openOther(browser, baseURL);
  await teacher.goto('/connexion');
  await signIn(teacher, await activeLogin(request, 'claire.martin'));
  await setUpSecondStep(teacher);
  await expect(
    teacher.getByRole('heading', { name: 'Vos accès' }),
  ).toBeVisible();
  await openPerson(teacher, 'aubert', 'Aubert Zoé');
  await teacher.getByRole('button', { name: 'Créer un nouveau code' }).click();
  await teacher.getByRole('button', { name: 'Créer le code' }).click();
  const printed = teacher.locator('gadia-code-sheet code');
  await expect(printed).toHaveCount(2);
  const [login, code] = await printed.allTextContents();

  await page
    .getByRole('button', {
      name: 'Reprendre les droits prêtés à Claire Martin',
    })
    .click();
  await expect(window).toContainText('ne marcheront plus');
  await checkScreen(page);
  await window.getByRole('button', { name: 'Reprendre les droits' }).click();
  await expect(page.getByText('Vous ne prêtez aucun droit.')).toBeVisible();

  const mother = await openOther(browser, baseURL);
  await mother.goto('/activation');
  await mother.getByLabel('Identifiant').fill(login);
  await mother.getByLabel('Code').fill(code);
  await mother.getByRole('button', { name: 'Vérifier le code' }).click();
  await expect(
    mother.getByText('Identifiant ou code incorrect.'),
  ).toBeVisible();
  await mother.context().close();
  await teacher.context().close();
});

test('shows one level to those who follow only this one', async ({
  page,
  request,
}) => {
  await page.goto('/personnes?type=pupil');
  await signIn(page, await activeLogin(request, 'celia.joly'));
  await setUpSecondStep(page);
  const classes = page.getByLabel('Classe ou groupe').getByRole('option');
  await expect(classes.filter({ hasText: '2de B' })).toHaveCount(1);
  await expect(classes.filter({ hasText: /^\s*(1re|Tle) / })).toHaveCount(0);
  const search = page.getByLabel('Rechercher par nom');
  await search.fill('martin lea');
  await expect(page.getByRole('link', { name: 'Martin Léa' })).toBeVisible();
  await search.fill('martin paul');
  await expect(page.getByRole('link', { name: 'Martin Paul' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Martin Léa' })).toHaveCount(0);
});

test('warns the management of a role taken for oneself', async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  const window = page.getByRole('dialog');
  await page.goto('/personnel');
  await signIn(page, await activeLogin(request, 'karim.picard'));
  await setUpSecondStep(page);
  await page.getByRole('button', { name: 'Donner un rôle' }).click();
  await window.getByLabel('Rechercher une personne').fill('picard karim');
  await window.getByRole('button', { name: /^Picard Karim/ }).click();
  await expect(window.getByRole('button', { name: 'Changer' })).toBeFocused();
  await window.getByLabel(/^Direction/).press('Space');
  await window.getByRole('button', { name: 'Donner le rôle' }).click();

  const end = page.getByRole('button', {
    name: 'Terminer le rôle Direction de Karim Picard',
  });
  await expect(end).toBeVisible();

  const management = await openOther(browser, baseURL);
  await management.goto('/connexion');
  await signIn(management, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(management);
  await expect(
    management.getByText('Karim Picard : rôle Direction').first(),
  ).toBeVisible();
  await checkScreen(management);
  await management.goto('/journal?evenement=role_given');
  await expect(
    management.getByText('Rôle Direction donné à Karim Picard').first(),
  ).toBeVisible();
  await management.context().close();

  await end.click();
  await window.getByRole('button', { name: 'Terminer le rôle' }).click();
  await expect(end).toBeHidden();
});
