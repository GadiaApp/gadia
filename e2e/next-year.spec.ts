import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

test('prepares the next year and places a pupil', async ({ page, request }) => {
  await page.goto('/annee/preparer');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  const isPrepared = page.getByRole('heading', {
    name: 'Comptes jamais activés',
  });
  const create = page.getByRole('button', { name: /^Créer l’année 20/ });
  await expect(isPrepared.or(create)).toBeVisible();
  await checkScreen(page);
  if (await create.isVisible()) {
    await create.click();
    await expect(
      page.getByText(/classes et groupes et \d+ enseignements recopiés/),
    ).toBeVisible();
  }
  await expect(
    page.getByRole('heading', { name: /^Préparer 20/, level: 1 }),
  ).toBeVisible();
  await expect(isPrepared).toBeVisible();
  await checkScreen(page);

  await page.getByRole('link', { name: 'Placer des élèves' }).click();
  await expect(
    page.getByRole('button', { name: 'Placer les élèves' }),
  ).toBeDisabled();
  await checkScreen(page);
  await page
    .getByRole('region', { name: 'Élèves à placer' })
    .locator('tbody tr, li')
    .filter({ hasText: 'À placer' })
    .first()
    .getByRole('checkbox')
    .press('Space');
  await page.getByLabel('Leur classe de la rentrée').selectOption({ index: 1 });
  await expect(page.getByText(/^Effectif de la/)).toBeVisible();
  await checkScreen(page);
  await page.getByRole('button', { name: /^Placer 1 élève en/ }).click();
  await expect(page.getByText(/^1 élève en .* à la rentrée\./)).toBeVisible();
  await expect(page.getByText('Aucun élève coché')).toBeVisible();
});
