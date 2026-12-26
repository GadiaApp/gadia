import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

const PUPILS = `Nom;Prénom;Date de naissance;Classe
Quillivic;Zoé;12/04/2011;2de A
Quillivic;Zoé;13/05/2011;2de A
Quillivic;Tom;12/04/2011;2de Inconnue
`;
const GUARDIANS = `Nom;Prénom;Nom de l’élève;Prénom de l’élève;Naissance de l’élève;Accès
Quillivic;Rose;Quillivic;Zoé;12/04/2011;Complet
`;
const CODE = '0699999Z';
const siecle = (root: string, year: string, content: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><${root}><PARAMETRES><UAJ>${CODE}</UAJ><ANNEE_SCOLAIRE>${year}</ANNEE_SCOLAIRE></PARAMETRES><DONNEES>${content}</DONNEES></${root}>`;

const csv = (name: string, text: string) => ({
  name,
  mimeType: 'text/csv',
  buffer: Buffer.from(text),
});
const xml = (name: string, text: string) => ({
  name,
  mimeType: 'text/xml',
  buffer: Buffer.from(text),
});

test.beforeEach(async ({ page, request }) => {
  test.skip(page.viewportSize()!.width < 768, 'An import needs a wide screen');
  await page.goto('/classes');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await page.getByRole('link', { name: 'Importer', exact: true }).click();
  await expect(page.getByText('Où trouver ces fichiers')).toBeVisible();
});

test('checks CSV files, decides, then applies them', async ({ page }) => {
  await page.getByRole('radio', { name: 'Fichiers CSV' }).press('Space');
  await page.getByRole('button', { name: 'Déposer les fichiers' }).click();
  await page
    .locator('input[type=file]')
    .setInputFiles([
      csv('eleves.csv', PUPILS),
      csv('responsables.csv', GUARDIANS),
    ]);
  await page.getByRole('button', { name: 'Associer les colonnes' }).click();
  await page.getByRole('button', { name: 'Vérifier les données' }).click();

  await expect(page.getByText('Rien n’est encore enregistré.')).toBeVisible({
    timeout: 20_000,
  });
  const apply = page.getByRole('button', { name: /^Appliquer/ });
  await expect(apply).toBeDisabled();
  await expect(page.getByText('2de Inconnue')).toBeVisible();
  await expect(page.getByText('Rose Quillivic')).toBeVisible();
  await checkScreen(page);

  await page.getByRole('radio', { name: 'Personne différente' }).press('Space');
  await expect(page.getByText('Tous les cas sont réglés')).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole('button', { name: /^Confirmer « Accès/ }).click();
  await expect(
    page.getByText('Tous les niveaux d’accès sont confirmés'),
  ).toBeVisible({ timeout: 20_000 });
  await page.getByText('2 élèves à ajouter').click();
  await expect(page.getByText('Classe : 2de A').first()).toBeVisible();
  await expect(apply).toBeEnabled();
  await checkScreen(page);

  await apply.click();
  await expect(page.getByText('L’import est terminé')).toBeVisible({
    timeout: 20_000,
  });
  await checkScreen(page);
  await page
    .getByRole('link', { name: 'Imprimer les codes des nouveaux comptes' })
    .click();
  await page.getByRole('searchbox').fill('quillivic');
  await expect(page.getByText('Quillivic Rose').first()).toBeVisible();
});

test('recognizes the files of SIECLE and STS-Web', async ({ page }) => {
  const place = await page.getByText(/Année \d{4}–/).textContent();
  const year = /\d{4}/.exec(place!)![0];
  await page.getByRole('button', { name: 'Déposer les fichiers' }).click();
  const sts = `<?xml version="1.0" encoding="UTF-8"?><STS_EDT><PARAMETRES><UAJ CODE="${CODE}"/><ANNEE_SCOLAIRE ANNEE="${year}"/></PARAMETRES><NOMENCLATURES/><DONNEES><STRUCTURE><DIVISIONS><DIVISION CODE="2Q"><LIBELLE_LONG>Seconde Q</LIBELLE_LONG></DIVISION></DIVISIONS></STRUCTURE><INDIVIDUS/></DONNEES></STS_EDT>`;
  const pupils = `<ELEVES><ELEVE ELEVE_ID="1204"><NOM_DE_FAMILLE>KERBRAT</NOM_DE_FAMILLE><PRENOM>Lise</PRENOM><DATE_NAISS>27/01/2011</DATE_NAISS></ELEVE></ELEVES><STRUCTURES><STRUCTURES_ELEVE ELEVE_ID="1204"><STRUCTURE><CODE_STRUCTURE>2Q</CODE_STRUCTURE><TYPE_STRUCTURE>D</TYPE_STRUCTURE></STRUCTURE></STRUCTURES_ELEVE></STRUCTURES>`;
  await page
    .locator('input[type=file]')
    .setInputFiles([
      xml('sts_emp.xml', sts),
      xml('Eleves.xml', siecle('BEE_ELEVES', year, pupils)),
      xml(
        'Structures.xml',
        siecle(
          'BEE_STRUCTURES',
          '2019',
          '<DIVISIONS><DIVISION CODE="2Q"><LIBELLE_LONG>Seconde Q</LIBELLE_LONG></DIVISION></DIVISIONS>',
        ),
      ),
    ]);
  await expect(
    page.getByText('Ce fichier concerne une autre année'),
  ).toBeVisible();
  await expect(page.getByText('Reconnu', { exact: true })).toHaveCount(2);
  await checkScreen(page);
  await page.getByRole('button', { name: 'Ignorer Structures.xml' }).click();
  await page
    .getByRole('button', { name: 'Continuer sans les responsables' })
    .click();

  const apply = page.getByRole('button', { name: 'Appliquer 2 modifications' });
  await expect(apply).toBeDisabled({ timeout: 20_000 });
  await page.getByLabel('Code de votre établissement').fill('0690000A');
  await apply.click();
  await expect(
    page.getByText('Ce code n’est pas celui des fichiers'),
  ).toBeVisible();
  await checkScreen(page);

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Abandonner l’import' }).click();
  await expect(page.getByText('Où trouver ces fichiers')).toBeVisible();
});
