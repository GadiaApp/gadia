import { expect, test } from '@playwright/test';

import { activeLogin, checkScreen, setUpSecondStep, signIn } from './school';

test('creates a subject, changes it, then deletes it', async ({
  page,
  request,
}, { project }) => {
  const name = `Théâtre ${project.name}`;
  await page.goto('/matieres');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Matières');
  await checkScreen(page);
  const panel = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Créer une matière' }).click();
  await panel.getByLabel('Nom', { exact: true }).fill(name);
  await panel.getByRole('radio', { name: 'Magenta' }).press('Space');
  await expect(panel.getByText('Couleur : Magenta')).toBeVisible();
  await panel.getByRole('button', { name: 'Ajouter un professeur' }).click();
  await panel.getByRole('searchbox').fill('hoarau');
  await panel.getByRole('button', { name: /^Hoarau Adèle Enseigne/ }).click();
  await expect(
    panel.getByRole('button', { name: 'Retirer Adèle Hoarau' }),
  ).toBeVisible();
  await checkScreen(page);
  await panel.getByRole('button', { name: 'Créer la matière' }).click();
  await expect(page.getByText(`${name} est créée.`)).toBeVisible();

  const row = page.getByRole('button', { name: new RegExp(name) });
  await row.click();
  await expect(panel.getByRole('radio', { name: 'Magenta' })).toBeChecked();
  await panel.getByLabel('Nom court').fill('THE');
  await panel.getByRole('button', { name: 'Mettre hors service' }).click();
  await checkScreen(page);
  await panel.getByRole('button', { name: 'Garder en service' }).click();
  await panel.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(`${name} est enregistrée.`)).toBeVisible();

  await row.click();
  await expect(panel.getByLabel('Nom court')).toHaveValue('THE');
  await panel.getByRole('button', { name: 'Supprimer cette matière' }).click();
  await panel.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText(`${name} est supprimée.`)).toBeVisible();
  await expect(row).toHaveCount(0);
});

test('offers the teachers of a subject first in a class', async ({
  page,
  request,
}) => {
  await page.goto('/enseignements');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await page.getByRole('searchbox').fill('hoarau');
  await page.locator('main').getByRole('link').first().click();
  await page.getByRole('button', { name: 'Modifier la matière' }).click();
  const panel = page.getByRole('dialog');
  await expect(
    panel.getByRole('button', { name: 'Retirer Adèle Hoarau' }),
  ).toBeVisible();
  await expect(
    panel.getByRole('heading', { name: 'Durée par semaine' }),
  ).toBeVisible();
  await checkScreen(page);
  await panel.getByRole('button', { name: 'Annuler' }).click();
  await page
    .getByRole('button', { name: 'Ajouter une classe ou un groupe' })
    .click();
  await panel.getByRole('button', { name: 'Ajouter un professeur' }).click();
  await panel.getByRole('button', { name: /^Hoarau Adèle/ }).click();
  await expect(panel.getByText('Titulaire, toute l’année')).toBeVisible();
});
