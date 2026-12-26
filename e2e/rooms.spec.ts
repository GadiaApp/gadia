import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

test('adds rooms, corrects one and names a type', async ({
  page,
  request,
}, info) => {
  await page.goto('/salles');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await expect(
    page.getByRole('heading', { name: 'Salles', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText(/salles en service/)).toBeVisible();
  await checkScreen(page);

  const prefix = `${info.project.name.slice(0, 2).toUpperCase()}${info.retry}`;
  await page.getByRole('button', { name: 'Ajouter une série' }).click();
  await page.getByLabel('De', { exact: true }).fill(`${prefix}-01`);
  await page.getByLabel('À', { exact: true }).fill(`${prefix}-03`);
  await expect(page.getByText('Aperçu : 3 salles')).toBeVisible();
  await checkScreen(page);
  await page.getByRole('button', { name: 'Créer 3 salles' }).click();
  await expect(page.getByText('3 salles créées.')).toBeVisible();

  await page
    .getByRole('searchbox', { name: 'Chercher une salle' })
    .fill(`${prefix}-02`);
  await page.getByRole('button', { name: `${prefix}-02` }).click();
  await page.getByLabel('Capacité, facultative').fill('24');
  await checkScreen(page);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(`${prefix}-02 est enregistrée.`)).toBeVisible();
  await expect(page.getByText(/24 places/)).toBeVisible();
  await page.getByRole('button', { name: `${prefix}-02` }).click();
  await page.getByRole('button', { name: 'Supprimer cette salle' }).click();
  await checkScreen(page);
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText(`${prefix}-02 est supprimée.`)).toBeVisible();

  await page.getByRole('button', { name: 'Types de salle' }).click();
  await page.getByRole('button', { name: 'Ajouter un type' }).click();
  await expect(page.locator('input:focus')).toHaveValue('Nouveau type');
  await page.keyboard.type(`Atelier ${prefix}`);
  await expect(
    page.getByRole('button', { name: `Supprimer Atelier ${prefix}` }),
  ).toBeVisible();
  await checkScreen(page);
  await page.getByRole('button', { name: 'Terminer' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});
