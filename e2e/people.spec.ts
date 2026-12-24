import {
  activeLogin,
  checkScreen,
  expect,
  PASSWORD,
  setUpSecondStep,
  signIn,
  test,
} from './school';

const heading = (name: string | RegExp) => ({ name, level: 1 }) as const;
const WIDTH = 595;

test('prints the codes of a class, and a pupil uses one', async ({
  page,
  request,
  browser,
  browserName,
  baseURL,
}) => {
  const login = await activeLogin(request, 'louise.boyer');
  await page.goto('/personnes');
  await signIn(page, login);
  await setUpSecondStep(page);
  await expect(page.getByRole('heading', heading('Personnes'))).toBeVisible();
  await checkScreen(page);

  await page.getByLabel('Rechercher par nom').fill('martin');
  await expect(page).toHaveURL(/recherche=martin/);
  await expect(page.getByText('Martin Léa')).toBeVisible();
  await page.getByLabel('Rechercher par nom').fill('');
  await page.getByLabel('Classe ou groupe').selectOption({ label: '2de B' });
  await page.getByLabel('Type').selectOption('Élèves');
  await page.getByLabel('Compte').selectOption('Sans compte');
  await expect(page).toHaveURL(/classe=.*type=pupil.*etat=none/);
  await page.getByRole('button', { name: /^Choisir (les|la) / }).click();
  await expect(page.getByText(/sélectionnés?$/)).toBeVisible();
  await checkScreen(page);
  await page.getByRole('button', { name: 'Créer les codes' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await checkScreen(page);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Créer les codes' })
    .click();

  await expect(
    page.getByRole('heading', heading('Codes à imprimer')),
  ).toBeVisible();
  const sheets = page.locator('gadia-code-sheet');
  await expect(sheets.first()).toBeVisible();
  await checkScreen(page);
  if (browserName === 'chromium') {
    const pdf = await page.pdf({ preferCSSPageSize: true });
    const pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? [];
    expect(pages).toHaveLength(await sheets.count());
    expect(pdf.toString('latin1')).toContain(`[0 0 ${WIDTH}`);
  }
  const [pupilLogin, code] = await sheets
    .first()
    .locator('code')
    .allTextContents();
  const kept = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]),
  );
  expect(kept).not.toContain(code);
  await page.getByText('Liste par classe, sans les codes').click();
  await expect(page.getByText(pupilLogin)).toBeVisible();
  await expect(page.getByText(code)).toHaveCount(0);
  await checkScreen(page);
  await page
    .getByRole('button', { name: 'Les feuilles sont imprimées' })
    .click();
  await page.getByRole('button', { name: 'J’ai toutes les feuilles' }).click();
  await expect(page.getByRole('heading', heading('Personnes'))).toBeVisible();

  const context = await browser.newContext({ baseURL });
  const pupil = await context.newPage();
  await pupil.goto('/activation');
  await pupil.getByLabel('Identifiant').fill(pupilLogin);
  await pupil.getByLabel('Code').fill(code);
  await pupil.getByRole('button', { name: 'Vérifier le code' }).click();
  await pupil.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await pupil.getByRole('button', { name: 'Activer mon compte' }).click();
  await expect(
    pupil.getByRole('heading', heading('Tableau de bord')),
  ).toBeVisible();
  await pupil.goto('/personnes');
  await expect(
    pupil.getByRole('heading', heading('Accès refusé')),
  ).toBeVisible();
  await checkScreen(pupil);
  await context.close();
});
