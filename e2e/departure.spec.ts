import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

test('ends the schooling of a pupil, then undoes it from their file', async ({
  page,
  request,
}, { project }) => {
  const dialog = page.getByRole('dialog');
  await page.goto('/classes');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  const place = project.name === 'phone' ? '2de E' : '2de F';
  await page
    .getByRole('link', { name: new RegExp(place) })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(place);

  const list = page.getByRole('main').locator('tbody tr, ul li');
  const line = list.first();
  const name = await line.getByRole('link').innerText();
  await line.getByRole('checkbox').press('Space');
  await page.getByRole('button', { name: 'Quitte l’établissement' }).click();
  await expect(dialog.getByText(/jusqu’au .* sans rien changer/)).toBeVisible();
  await checkScreen(page);
  await dialog.getByRole('button', { name: 'Enregistrer le départ' }).click();
  await expect(
    page.getByText(/quittera l’établissement après le/),
  ).toBeVisible();

  await page.getByRole('link', { name }).click();
  await expect(
    page.getByText('Cet élève va quitter l’établissement.'),
  ).toBeVisible();
  await checkScreen(page);
  await page.getByRole('button', { name: 'Annuler le départ' }).click();
  await expect(page.getByText('Le départ est annulé.')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Quitte l’établissement' }),
  ).toBeVisible();
});
