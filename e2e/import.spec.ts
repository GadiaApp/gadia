import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

const heading = (name: string) => ({ name, level: 1 }) as const;

const PUPILS = `Nom;Prénom;Arrivée;Classe
Barbier;Maël;12/04/2011;2de B
Boyer;Manon;03/11/2011;2de B
`;

test('prepares an import from a file, or sends a phone to a computer', async ({
  page,
  request,
}) => {
  await page.goto('/classes/importer');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await expect(page.getByRole('heading', heading('Importer'))).toBeVisible();

  if (page.viewportSize()!.width < 768) {
    await expect(page.getByText('Continuez sur un ordinateur')).toBeVisible();
    await checkScreen(page);
    return;
  }

  await expect(page.getByText('Où trouver ces fichiers')).toBeVisible();
  await checkScreen(page);
  const template = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Professeurs' }).click();
  expect((await template).suggestedFilename()).toBe('professeurs.csv');
  await page.getByRole('radio', { name: 'Fichiers CSV' }).press('Space');
  await page.getByRole('button', { name: 'Déposer les fichiers' }).click();

  await expect(page.getByText('Déposez un fichier au moins')).toBeVisible();
  const files = page.locator('input[type=file]');
  await files.setInputFiles([
    { name: 'vide.csv', mimeType: 'text/csv', buffer: Buffer.from('\n') },
    { name: 'eleves.csv', mimeType: 'text/csv', buffer: Buffer.from(PUPILS) },
  ]);
  await expect(page.getByText('1 fichier refusé')).toBeVisible();
  await expect(page.getByText('Professeurs, 2 lignes')).toBeVisible();
  await checkScreen(page);
  await page.getByRole('button', { name: 'Ignorer vide.csv' }).click();
  await page.getByRole('button', { name: 'Associer les colonnes' }).click();

  await page.getByLabel('Contenu de eleves.csv').selectOption('Élèves');
  await expect(page.getByLabel('Champ de Gadia pour Nom')).toHaveValue(
    'lastName',
  );
  await expect(page.getByText('Il manque la date de naissance')).toBeVisible();
  await checkScreen(page);
  await page
    .getByLabel('Champ de Gadia pour Arrivée')
    .selectOption('Date de naissance, obligatoire');
  await expect(
    page.getByRole('button', { name: 'Vérifier les données' }),
  ).toBeEnabled();
  await page.reload();
  await expect(page.getByLabel('Champ de Gadia pour Arrivée')).toHaveValue(
    'birthDate',
  );
  await checkScreen(page);

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Abandonner l’import' }).click();
  await expect(page.getByText('Où trouver ces fichiers')).toBeVisible();
});
