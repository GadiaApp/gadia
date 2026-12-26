import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

test('adds a pupil, then finds them again before a second record', async ({
  page,
  request,
}, { project, retry }) => {
  test.setTimeout(60_000);
  const lastName = `Kerloc ${project.name} ${retry}`;
  const window = page.getByRole('dialog');
  const fill = async (firstName: string) => {
    await page.getByRole('button', { name: 'Ajouter une personne' }).click();
    await window.getByLabel(/^Élève/).press('Space');
    await window.getByLabel('Prénom').fill(firstName);
    await window.getByLabel('Nom de famille').fill(lastName);
    await window.getByLabel('Date de naissance').fill('2011-04-12');
    await window
      .getByLabel('Classe', { exact: true })
      .selectOption({ index: 1 });
  };

  await page.goto('/personnes');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await page.getByRole('button', { name: 'Ajouter une personne' }).click();
  await checkScreen(page);
  await page.keyboard.press('Escape');

  await fill('Anne');
  await checkScreen(page);
  await window.getByRole('button', { name: 'Ajouter l’élève' }).click();
  await expect(
    page.getByRole('heading', { name: `Anne ${lastName}`, level: 1 }),
  ).toBeVisible();

  await page.goto('/personnes');
  await fill('Anne-Lou');
  await window.getByRole('button', { name: 'Ajouter l’élève' }).click();
  await expect(window.getByText('Est-ce la même personne ?')).toBeVisible();
  await expect(window.getByText('Né le 12 avril 2011')).toBeVisible();
  await checkScreen(page);
  await window
    .getByRole('button', { name: 'C’est quelqu’un d’autre, créer sa fiche' })
    .click();
  await expect(
    page.getByRole('heading', { name: `Anne-Lou ${lastName}`, level: 1 }),
  ).toBeVisible();
});
