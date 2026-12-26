import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

const heading = (name: string) => ({ name, level: 1 }) as const;

test('adds a guardian, changes their record, then removes the access', async ({
  page,
  request,
}, { project }) => {
  test.setTimeout(60_000);
  const firstName = `Ada ${project.name}`;
  const name = `${firstName} Lovelace`;
  const window = page.getByRole('dialog');
  const guardian = page
    .getByRole('list', { name: 'Responsables' })
    .getByRole('listitem')
    .filter({ hasText: name });

  await page.goto('/personnes?type=pupil');
  await signIn(page, await activeLogin(request, 'louise.boyer'));
  await setUpSecondStep(page);
  await page.getByLabel('Rechercher par nom').fill('martin');
  const line = page
    .locator('tr, li')
    .filter({ has: page.getByRole('link', { name: 'Martin Léa' }) });
  await expect(line).toContainText('2de B');
  await expect(line).toContainText(/\d responsable/);
  await checkScreen(page);
  await page.getByRole('link', { name: 'Martin Léa' }).click();
  await expect(page.getByRole('heading', heading('Léa Martin'))).toBeVisible();
  await expect(page.getByText('2de B')).toBeVisible();
  await checkScreen(page);

  const digits = String(project.name.length).padStart(10, '0');
  await page.getByLabel('INE').fill(`${digits} a`);
  await page.getByLabel('Lieu de naissance').fill(`Lyon ${project.name}`);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByLabel('INE')).toHaveValue(`${digits}A`);
  await checkScreen(page);

  await page.getByRole('button', { name: 'Ajouter un responsable' }).click();
  await window.getByLabel('Rechercher une personne').fill('martin');
  await expect(
    window.getByRole('list', { name: 'Personnes trouvées' }),
  ).toBeVisible();
  await checkScreen(page);
  await window
    .getByRole('button', { name: 'Créer une nouvelle personne' })
    .click();
  await window.getByLabel('Prénom').fill(firstName);
  await window.getByLabel('Nom de famille').fill('Lovelace');
  await expect(
    window.getByText('Personne d’autre ne porte ce nom.'),
  ).toBeVisible();
  await window.getByLabel(/^Suivi/).press('Space');
  await checkScreen(page);
  await window.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(guardian).toContainText('Suivi');

  await guardian.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', heading(name))).toBeVisible();
  await page.getByLabel('Téléphone').fill('06 00 00 00 01');
  let questions = 0;
  page.once('dialog', (dialog) => {
    questions++;
    dialog.dismiss();
  });
  await page.getByRole('link', { name: 'Léa Martin' }).click();
  await expect(page.getByLabel('Téléphone')).toHaveValue('06 00 00 00 01');
  expect(questions).toBe(1);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Fiche enregistrée.')).toBeVisible();
  await checkScreen(page);
  await page.getByRole('link', { name: 'Léa Martin' }).click();
  await expect(guardian).toContainText('06 00 00 00 01');

  await guardian.getByRole('button', { name: /^Changer l’accès/ }).click();
  await window.getByLabel(/^Aucun accès/).press('Space');
  await window.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(window).toContainText(`${name} ne verra plus rien de Léa`);
  await checkScreen(page);
  await window.getByRole('button', { name: 'Retirer l’accès' }).click();
  await expect(guardian).toContainText('Aucun accès');
  await page.reload();
  await expect(guardian).toContainText('Aucun accès');
});
