import {
  activeLogin,
  checkScreen,
  expect,
  PASSWORD,
  setUpSecondStep,
  signIn,
  signOut,
  test,
} from './school';

const heading = (name: string | RegExp) => ({ name, level: 1 }) as const;
const A4 = /\/MediaBox \[0 0 59[45][.\d]* 84[12]/;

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
  await expect(page.getByText('Martin Léa')).toBeVisible();
  expect(page.url()).not.toContain('martin');
  const everybody = page.waitForResponse(/people\?page=1$/);
  await page.getByLabel('Rechercher par nom').fill('');
  await everybody;
  await page.getByLabel('Classe ou groupe').selectOption({ label: '2de B' });
  await page.getByLabel('Type de personne').selectOption('Élèves');
  const listed = page.waitForResponse(/status=pending/);
  await page.getByLabel('État du compte').selectOption('Jamais activé');
  await listed;
  await expect(page).toHaveURL(/classe=.*type=pupil.*etat=pending/);
  await page.getByRole('button', { name: /^Choisir (les|la) / }).click();
  await expect(page.getByText(/\d+ sélectionnés?/)).toBeVisible();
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
    expect(pdf.toString('latin1')).toMatch(A4);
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
  await expect(pupil.getByRole('heading', { name: 'Vos accès' })).toBeVisible();
  await pupil.goto('/personnes');
  await expect(
    pupil.getByRole('heading', heading('Accès refusé')),
  ).toBeVisible();
  await checkScreen(pupil);
  await context.close();
});

test('empties the sheets when the session closes in another tab', async ({
  page,
  context,
  request,
}) => {
  const login = await activeLogin(request, 'louise.boyer');
  await page.goto('/personnes');
  await signIn(page, login);
  await setUpSecondStep(page);
  await page.getByLabel('Rechercher par nom').fill('martin');
  await page
    .getByRole('checkbox', { name: 'Sélectionner Martin Léa' })
    .press('Space');
  await page.getByRole('button', { name: 'Créer les codes' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Créer les codes' })
    .click();
  await expect(page.locator('gadia-code-sheet')).toHaveCount(1);
  let questions = 0;
  page.on('dialog', (dialog) => {
    questions++;
    dialog.dismiss();
  });
  const other = await context.newPage();
  await other.goto('/');
  await signOut(other);
  await expect(page.getByRole('heading', heading('Connexion'))).toBeVisible();
  await expect(page.locator('gadia-code-sheet')).toHaveCount(0);
  expect(questions).toBe(0);
});
