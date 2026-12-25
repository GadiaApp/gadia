import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

const heading = (name: string) => ({ name, level: 1 }) as const;

/** The smallest image that a browser draws: one point */
const POINT = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test('gives a role, ends it, and finds both in the log', async ({
  page,
  request,
}, { project }) => {
  const name = `Grace ${project.name}`;
  const window = page.getByRole('dialog');
  const end = page.getByRole('button', {
    name: `Terminer le rôle Vie scolaire de ${name} Hopper`,
  });

  await page.goto('/personnel');
  await signIn(page, await activeLogin(request, 'karim.picard'));
  await setUpSecondStep(page);
  await expect(page.getByRole('heading', heading('Personnel'))).toBeVisible();
  await expect(page.getByText('Nommez un second administrateur')).toBeVisible();
  await checkScreen(page);

  await page.getByRole('button', { name: 'Donner un rôle' }).click();
  await window.getByLabel('Rechercher une personne').fill('hopper');
  await window
    .getByRole('button', { name: 'Créer une nouvelle personne' })
    .click();
  await window.getByLabel('Prénom').fill(name);
  await window.getByLabel('Nom de famille').fill('Hopper');
  await expect(
    window.getByText('Personne d’autre ne porte ce nom.'),
  ).toBeVisible();
  await window.getByLabel(/^Vie scolaire/).press('Space');
  await window.getByLabel('Seconde').press('Space');
  await checkScreen(page);
  await window.getByRole('button', { name: 'Donner le rôle' }).click();
  await expect(
    page.getByText(`${name} Hopper ne peut pas encore se connecter`),
  ).toBeVisible();
  await checkScreen(page);

  await end.click();
  await window.getByLabel('Après un jour choisi').press('Space');
  await checkScreen(page);
  await window.getByLabel(/^Tout de suite/).press('Space');
  await window.getByRole('button', { name: 'Terminer le rôle' }).click();
  await expect(end).toBeHidden();

  await page.goto('/journal');
  await expect(
    page.getByText(
      `Rôle Vie scolaire terminé pour ${name} Hopper, par Karim Picard`,
    ),
  ).toBeVisible();
  await checkScreen(page);
  await page.getByLabel('Événement').selectOption('Rôle attribué');
  await expect(
    page.getByText(
      `Rôle Vie scolaire donné à ${name} Hopper, par Karim Picard`,
    ),
  ).toBeVisible();
  await expect(page.getByText(/terminé pour/)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Consultations' }).click();
  await expect(
    page.getByText('Karim Picard a consulté la liste du personnel').first(),
  ).toBeVisible();
  await checkScreen(page);
});

test('changes the logo and a right of the school', async ({
  page,
  request,
}) => {
  await page.goto('/reglages');
  await signIn(page, await activeLogin(request, 'karim.picard'));
  await setUpSecondStep(page);
  await expect(page.getByRole('heading', heading('Réglages'))).toBeVisible();
  await checkScreen(page);

  await page.setInputFiles('input[type=file]', {
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: POINT,
  });
  await expect(page.getByText('Aperçu, pas encore enregistré')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le logo' }).click();
  await expect(page.getByText('Logo enregistré.')).toBeVisible();
  const logo = page.locator('gadia-school-form .ae-school__mark img');
  await expect(logo).toHaveAttribute('src', /^\/api\/school\/logo\//);
  expect(
    await logo.evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBe(1);
  await page.getByRole('button', { name: 'Retirer le logo' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Retirer' })
    .click();
  await expect(page.getByText('Logo retiré.')).toBeVisible();
  await expect(logo).toHaveCount(0);

  const right = page.getByRole('switch');
  await right.press('Space');
  await expect(page.getByText('Réglage enregistré.')).toBeVisible();
  await page.reload();
  await expect(right).toBeChecked();
  await right.press('Space');
  await expect(right).toBeEnabled();
  await page.reload();
  await expect(right).not.toBeChecked();
});

test('lends a right to a colleague, then takes it back', async ({
  page,
  request,
}) => {
  const window = page.getByRole('dialog');
  await page.goto('/prets');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await expect(
    page.getByRole('heading', heading('Prêts de droits')),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Prêter des droits' }).click();
  await window.getByLabel('Rechercher un collègue').fill('martin');
  await window.getByRole('button', { name: 'Martin Claire' }).click();
  await expect(window.getByRole('button', { name: 'Changer' })).toBeFocused();
  await window.getByLabel('Lire le journal').press('Space');
  await window
    .getByLabel('Dernier jour')
    .fill(new Date().toLocaleDateString('sv'));
  await checkScreen(page);
  await window.getByRole('button', { name: 'Prêter', exact: true }).click();
  const back = page.getByRole('button', {
    name: 'Reprendre les droits prêtés à Claire Martin',
  });
  await expect(back).toBeVisible();
  await checkScreen(page);
  await back.click();
  await window.getByRole('button', { name: 'Reprendre les droits' }).click();
  await expect(page.getByText('Vous ne prêtez aucun droit.')).toBeVisible();
});
