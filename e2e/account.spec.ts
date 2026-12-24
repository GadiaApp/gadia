import {
  activeLogin,
  checkScreen,
  expect,
  PASSWORD,
  signIn,
  test,
} from './school';

test('manages the password and the devices', async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const login = await activeLogin(request);
  const openElsewhere = async (password: string) => {
    const context = await browser.newContext({ baseURL });
    const other = await context.newPage();
    await other.goto('/compte');
    await signIn(other, login, password);
    await expect(
      other.getByText('Cet appareil', { exact: true }),
    ).toBeVisible();
    return other;
  };
  const first = await openElsewhere(PASSWORD);
  await page.goto('/compte');
  await signIn(page, login);
  const devices = page.getByRole('listitem').filter({
    has: page.getByRole('button', { name: /^Déconnecter / }),
  });
  await expect(devices).toHaveCount(2);
  await expect(
    page.getByText('Connexion', { exact: true }).first(),
  ).toBeVisible();
  await checkScreen(page);

  const change = async (current: string, next: string) => {
    await page.getByLabel('Mot de passe actuel').fill(current);
    await page.getByLabel('Nouveau mot de passe').fill(next);
    await page.getByRole('button', { name: 'Changer le mot de passe' }).click();
  };
  await change('pas le bon', 'une autre phrase courte');
  await expect(page.getByText('Ce mot de passe est incorrect.')).toBeVisible();
  await checkScreen(page);
  await change(PASSWORD, 'une autre phrase courte');
  await expect(page.getByText('Mot de passe changé.')).toBeVisible();
  await expect(devices).toHaveCount(1);
  await first
    .getByRole('button', { name: 'Changer le mot de passe' })
    .waitFor();
  await first.getByLabel('Mot de passe actuel').fill('x');
  await first.getByLabel('Nouveau mot de passe').fill('x');
  await first.getByRole('button', { name: 'Changer le mot de passe' }).click();
  await expect(first).toHaveURL('/connexion?retour=%2Fcompte');

  const second = await openElsewhere('une autre phrase courte');
  await page.reload();
  await expect(devices).toHaveCount(2);
  await page
    .getByRole('button', { name: 'Déconnecter tous les autres appareils' })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await checkScreen(page);
  await page.getByRole('button', { name: 'Déconnecter les appareils' }).click();
  await expect(devices).toHaveCount(1);
  await second.reload();
  await expect(second).toHaveURL('/connexion?retour=%2Fcompte');
  await first.context().close();
  await second.context().close();
});
