import {
  activeLogin,
  checkScreen,
  expect,
  newCode,
  PASSWORD,
  phoneCode,
  setUpSecondStep,
  signIn,
  test,
} from './school';

const CODE = 'Code à 6 chiffres';
const heading = (name: string | RegExp) => ({ name, level: 1 }) as const;

test('protects an administrator from the first sign-in', async ({
  page,
  request,
}) => {
  const login = await activeLogin(request, 'karim.picard');
  await page.goto('/compte');
  await signIn(page, login);
  await expect(
    page.getByRole('heading', heading('Double authentification')),
  ).toBeFocused();
  const { secret, backupCodes } = await setUpSecondStep(page, true);
  await expect(page.getByRole('heading', heading('Mon compte'))).toBeVisible();
  await expect(page).toHaveURL('/compte');
  await expect(
    page.getByText('Il vous reste 10 codes de secours.'),
  ).toBeVisible();
  await page.reload();
  await checkScreen(page);

  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await signIn(page, login);
  await expect(
    page.getByRole('heading', heading('Vérification')),
  ).toBeVisible();
  await checkScreen(page);
  await page.getByLabel(CODE).focus();
  await page.keyboard.type('000000');
  await expect(page.getByText(/Ce code est incorrect/)).toBeVisible();
  await expect(page.getByLabel(CODE)).toBeFocused();
  await checkScreen(page);
  await page.keyboard.type(phoneCode(secret, 0));
  await expect(page.getByRole('heading', heading(/^Bonjour/))).toBeVisible();

  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await signIn(page, login);
  await page
    .getByRole('button', { name: 'Utiliser un code de secours' })
    .click();
  await page.getByLabel('Code de secours').fill(backupCodes[0]);
  await checkScreen(page);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', heading(/^Bonjour/))).toBeVisible();
});

test('is not avoided with a new printed code', async ({ page, request }) => {
  const login = await activeLogin(request, 'jade.brun');
  await page.goto('/connexion');
  await signIn(page, login);
  const { secret } = await setUpSecondStep(page);
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await page.getByRole('link', { name: 'Activer mon compte' }).click();
  await expect(page.getByLabel('Code')).toBeVisible();
  await page.getByLabel('Identifiant').fill(login);
  await page.getByLabel('Code').fill(newCode(login));
  await page.getByRole('button', { name: 'Vérifier le code' }).click();
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Activer mon compte' }).click();
  await expect(
    page.getByRole('heading', heading('Vérification')),
  ).toBeVisible();
  await page.getByLabel(CODE).fill(phoneCode(secret, 0));
  await expect(page.getByRole('heading', heading(/^Bonjour/))).toBeVisible();
});

test('is added then removed by a teacher', async ({ page, request }) => {
  const login = await activeLogin(request, 'claire.martin');
  await page.goto('/compte');
  await signIn(page, login);
  await page
    .getByRole('link', { name: 'Activer la double authentification' })
    .click();
  const { secret } = await setUpSecondStep(page);
  await expect(page.getByText('Activée', { exact: true })).toBeVisible();

  await page.route(
    '**/api/account/mfa',
    (route) =>
      route.fulfill({
        status: 403,
        json: {
          success: false,
          error: { status: 403, code: 'E_PROOF_REQUIRED', needs: 'code' },
        },
      }),
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Retirer', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Retirer la double authentification' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Confirmez que c’est vous' });
  await expect(dialog.getByLabel(CODE)).toBeFocused();
  await checkScreen(page);
  await page.keyboard.type(phoneCode(secret, 0));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('link', { name: 'Activer la double authentification' }),
  ).toBeVisible();
  await checkScreen(page);
});
