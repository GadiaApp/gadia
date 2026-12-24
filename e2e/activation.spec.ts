import {
  checkScreen,
  expect,
  newCode,
  nextLogin,
  PASSWORD,
  signIn,
  test,
} from './school';

test('activates an account with the printed code', async ({ page }) => {
  const login = nextLogin();
  const code = newCode(login);
  const typeCode = async () => {
    await expect(page.getByLabel('Code')).toBeVisible();
    await page.getByLabel('Identifiant').fill(login);
    await page.getByLabel('Code').fill(code.toLowerCase().replaceAll('-', ' '));
    await page.getByRole('button', { name: 'Vérifier le code' }).click();
  };
  await page.goto('/connexion');
  await page.getByRole('link', { name: 'Activer mon compte' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Activer mon compte',
  );
  await checkScreen(page);
  await typeCode();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Bonjour /);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await checkScreen(page);

  await page.reload();
  await typeCode();
  const password = page.getByLabel('Mot de passe', { exact: true });
  await password.fill('court');
  await page.getByRole('button', { name: 'Activer mon compte' }).click();
  await expect(page.getByText('Ce mot de passe est trop court.')).toBeVisible();
  await checkScreen(page);
  await password.fill(PASSWORD);
  await page.getByRole('button', { name: 'Activer mon compte' }).click();
  await expect(
    page.getByRole('link', { name: 'Gérer mon compte' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await signIn(page, login);
  await expect(
    page.getByRole('link', { name: 'Gérer mon compte' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await page.getByRole('link', { name: 'Activer mon compte' }).click();
  await typeCode();
  await expect(page.getByText('Identifiant ou code incorrect.')).toBeVisible();
});
