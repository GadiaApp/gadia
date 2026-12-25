import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

test('goes from the classes to the pupils and the courses of one', async ({
  page,
  request,
}) => {
  await page.goto('/classes');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await expect(page.getByRole('heading', { name: 'Seconde' })).toBeVisible();
  await expect(page.getByText(/20 classes, 12 groupes, /)).toBeVisible();
  await checkScreen(page);

  await page.getByLabel('Type').selectOption('Groupes seulement');
  await expect(page.getByRole('link', { name: /2de B/ })).toHaveCount(0);
  await page.getByLabel('Type').selectOption('Classes et groupes');
  const search = page.getByRole('searchbox');
  await search.fill('rien du tout');
  await expect(page.getByText(/^Aucun résultat pour/)).toBeVisible();
  await checkScreen(page);
  await search.fill('2de b');
  await page.getByRole('link', { name: /2de B/ }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('2de B');
  await expect(page.getByText('Martin Léa').first()).toBeVisible();
  await checkScreen(page);
  await page.getByRole('tab', { name: /^Enseignements/ }).click();
  await expect(page.getByText(/ du 3 au 21 mars/)).toBeVisible();
  await checkScreen(page);
});

test('shows a teacher the classes they teach', async ({ page, request }) => {
  await page.goto('/classes');
  await signIn(page, await activeLogin(request, 'claire.martin'));
  await page.getByRole('link', { name: /2de B/ }).click();
  await expect(page.getByText('Martin Léa').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Martin Léa' })).toHaveCount(0);
  await page.goto('/classes?annee=inconnue&niveau=inconnu');
  await expect(page.getByText('Aucun résultat')).toBeVisible();
});
