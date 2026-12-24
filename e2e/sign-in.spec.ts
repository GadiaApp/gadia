import {
  activeLogin,
  checkScreen,
  expect,
  signIn,
  test,
  openMenu,
  signOut,
} from './school';

const heading = (name: string | RegExp) => ({ name, level: 1 }) as const;

test('goes back to the page asked before signing in', async ({
  page,
  request,
}) => {
  const login = await activeLogin(request);
  await page.goto('/compte');
  await expect(page.getByRole('heading', heading('Connexion'))).toBeVisible();
  await checkScreen(page);
  await signIn(page, login, 'pas le bon mot de passe');
  await expect(
    page.getByText('Identifiant ou mot de passe incorrect.'),
  ).toBeVisible();
  await checkScreen(page);
  await signIn(page, login.toUpperCase());
  await expect(page.getByRole('heading', heading('Mon compte'))).toBeVisible();
  await expect(page).toHaveURL('/compte');
  await page.reload();
  await expect(page.getByRole('heading', heading('Mon compte'))).toBeVisible();
});

test('works with the keyboard only', async ({ page, request, browserName }) => {
  const nextLink = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const login = await activeLogin(request);
  await page.goto('/connexion');
  await page.getByLabel('Identifiant').focus();
  await page.keyboard.type(login);
  await page.keyboard.press('Tab');
  await page.keyboard.type('une phrase assez courte');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', heading(/^Tableau de bord/)),
  ).toBeFocused();
  await page.reload();
  await expect(
    page.getByRole('heading', heading(/^Tableau de bord/)),
  ).toBeVisible();
  await page.keyboard.press(nextLink);
  await expect(
    page.getByRole('link', { name: 'Aller au contenu' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page).toHaveURL('/');
  await page.keyboard.press(nextLink);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', heading('Mon compte'))).toBeFocused();
  await page.getByRole('button', { name: /^Menu de / }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('menuitem', { name: 'Mon compte' }),
  ).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', heading('Connexion'))).toBeVisible();
});

test('leaves nothing on a shared computer', async ({
  page,
  context,
  request,
}) => {
  const login = await activeLogin(request);
  await page.goto('/connexion');
  await page.getByText('Ordinateur partagé').click();
  await signIn(page, login);
  await expect(
    page.getByRole('heading', heading(/^Tableau de bord/)),
  ).toBeVisible();
  const cookies = await context.cookies();
  const session = cookies.find(({ name }) => name.endsWith('gadia_session'));
  expect(session).toMatchObject({
    expires: -1,
    httpOnly: true,
    sameSite: 'Lax',
  });

  const neighbour = await context.newPage();
  await neighbour.goto('/compte');
  await expect(
    neighbour.getByText('Cet appareil', { exact: true }),
  ).toBeVisible();
  await openMenu(page);
  await page.getByRole('menuitem', { name: 'Mon compte' }).click();
  await expect(page.getByText('Cet appareil', { exact: true })).toBeVisible();

  await signOut(page);
  await expect(page.getByRole('heading', heading('Connexion'))).toBeVisible();
  await expect(
    neighbour.getByRole('heading', heading('Connexion')),
  ).toBeVisible();
  await expect(
    neighbour.getByText('Cet appareil', { exact: true }),
  ).toHaveCount(0);
  await page.goBack({ waitUntil: 'commit' });
  await expect(page.getByRole('heading', heading('Connexion'))).toBeVisible();
  await expect(page.getByText('Cet appareil', { exact: true })).toHaveCount(0);
});

test('keeps what was typed when the network is cut', async ({
  page,
  context,
  request,
}) => {
  const login = await activeLogin(request);
  await page.goto('/connexion');
  await expect(page.getByLabel('Identifiant')).toBeVisible();
  await context.setOffline(true);
  await signIn(page, login);
  await expect(page.getByText('Gadia ne répond pas.')).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(
    page.getByRole('heading', heading(/^Tableau de bord/)),
  ).toBeVisible();
  await checkScreen(page);
});

test('says how long to wait after too many attempts', async ({
  page,
  request,
  playwright,
  baseURL,
}) => {
  const login = await activeLogin(request);
  const stranger = await playwright.request.newContext({ baseURL });
  await expect(async () => {
    const data = { login, password: 'faux' };
    const answer = await stranger.post('/api/auth/login', { data });
    expect(answer.status()).toBe(429);
  }).toPass({ intervals: [10] });
  await page.goto('/connexion');
  await signIn(page, login);
  await expect(
    page.getByText(/Trop de tentatives. Réessayez dans \d+\sminutes?\./),
  ).toBeVisible();
});

test('shows the state of the server when it is down', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/compte');
  await expect(
    page.getByRole('heading', heading('Serveur indisponible')),
  ).toBeVisible();
  await expect(page.getByText('Le serveur ne répond pas.')).toBeVisible();
  await checkScreen(page);
  await page.unroute('**/api/**');
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByRole('heading', heading('Connexion'))).toBeVisible();
  await expect(page).toHaveURL('/connexion?retour=%2Fcompte');
});

test('explains the other addresses', async ({ page }) => {
  await page.goto('/rien/du/tout');
  await expect(
    page.getByRole('heading', heading('Page introuvable')),
  ).toBeVisible();
  await checkScreen(page);
  await page.goto('/mot-de-passe-oublie');
  await expect(
    page.getByRole('heading', heading('Mot de passe oublié')),
  ).toBeVisible();
  await checkScreen(page);
});

test('says that a page could not be downloaded', async ({ page, context }) => {
  await page.goto('/connexion');
  const link = page.getByRole('link', { name: 'Activer mon compte' });
  await expect(link).toBeVisible();
  await context.setOffline(true);
  await link.click();
  await expect(
    page.getByRole('heading', heading('Page indisponible')),
  ).toBeVisible();
  await context.setOffline(false);
  await checkScreen(page);
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(
    page.getByRole('heading', heading('Activer mon compte')),
  ).toBeVisible();
});
