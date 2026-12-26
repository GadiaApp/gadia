import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

test('changes the calendar of the year', async ({ page, request }, info) => {
  await page.goto('/annee');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await expect(
    page.getByRole('heading', { name: 'Année scolaire', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('Du 1er septembre')).not.toHaveCount(0);
  await checkScreen(page);

  await page.getByRole('button', { name: 'Modifier Trimestres' }).click();
  const start = page.getByLabel('Début').nth(1);
  const day = await start.inputValue();
  await start.fill(`${day.slice(0, 4)}-10-05`);
  await expect(page.getByText(/^Deux périodes se chevauchent/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Enregistrer les dates' }),
  ).toBeDisabled();
  await checkScreen(page);
  await start.fill(day);
  await page.getByRole('button', { name: 'Enregistrer les dates' }).click();
  await expect(
    page.getByText('Trimestres : dates enregistrées.'),
  ).toBeVisible();

  const name = `Pont ${info.project.name} ${info.retry}`;
  await page.getByRole('button', { name: 'Ajouter une fermeture' }).click();
  await page.getByLabel('Nom', { exact: true }).fill(name);
  await page.getByLabel('Type').selectOption('Pont');
  await checkScreen(page);
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByRole('button', { name: `Supprimer ${name}` }).click();
  await expect(page.getByText('redeviendra un jour de cours')).toBeVisible();
  await checkScreen(page);
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText(`${name} : fermeture supprimée.`)).toBeVisible();
});

test('adds the official calendar', async ({ page, request }, info) => {
  const day = `2027-06-${info.project.name === 'phone' ? 14 : 15}`;
  const name = `Journée ${info.project.name}`;
  await page.route('**/official-closures?*', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: [
          {
            name,
            kind: 'bridge',
            startsOn: day,
            endsOn: day,
            isLocal: false,
            isKnown: false,
          },
        ],
      },
    }),
  );
  await page.goto('/annee');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await page
    .getByRole('button', { name: 'Importer le calendrier officiel' })
    .click();
  await page.getByLabel('Académie').selectOption('Lyon');
  const add = page.getByRole('button', { name: 'Ajouter 1 fermeture' });
  await expect(add).toBeEnabled();
  await checkScreen(page);
  await add.click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText(name)).not.toHaveCount(0);
});

test('adds, moves and deletes a level', async ({ page, request }, info) => {
  await page.goto('/annee');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  const name = `Niveau ${info.project.name} ${info.retry}`;
  await page.getByRole('button', { name: 'Ajouter un niveau' }).click();
  await page.getByLabel('Nom du niveau').fill(name);
  await page.getByLabel('Nom du niveau').press('Enter');
  await expect(
    page.getByText(new RegExp(`${name}.* pas de découpage`)),
  ).toBeVisible();
  const up = page.getByRole('button', { name: `Monter ${name}` });
  await up.click();
  await expect(up).toBeFocused();
  await page.getByRole('button', { name: `Renommer ${name}` }).click();
  await page.getByRole('button', { name: `Supprimer ${name}` }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText(`Niveau ${name} supprimé.`)).toBeVisible();
});
