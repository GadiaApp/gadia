import {
  activeLogin,
  checkScreen,
  expect,
  openMenu,
  setUpSecondStep,
  signIn,
  test,
} from './school';

const NAME = 'Lycée polyvalent Marguerite-Yourcenar de Saint-Barthélemy';
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><circle cx="30" cy="30" r="28" fill="#0a6"/></svg>`;

test('shows the school and its menu', async ({ page, request }) => {
  await page.route('**/api/school', (route) =>
    route.fulfill({
      json: { success: true, data: { name: NAME, logo: '/api/school/logo/1' } },
    }),
  );
  await page.route('**/api/school/logo/1', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: LOGO }),
  );
  const login = await activeLogin(request);
  await page.goto('/connexion');
  await expect(page.getByText(NAME)).toBeVisible();
  await checkScreen(page);
  await signIn(page, login);
  await expect(page.getByRole('heading', { name: 'Vos accès' })).toBeVisible();
  await expect(page.getByText(NAME).filter({ visible: true })).toHaveCount(1);
  await checkScreen(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await openMenu(page);
  await expect(page.getByRole('menuitem')).toHaveCount(2);
  await checkScreen(page);
});

test('opens the menu of a phone', async ({ page, request }) => {
  const login = await activeLogin(request);
  await page.goto('/connexion');
  await signIn(page, login);
  await page.setViewportSize({ width: 360, height: 740 });
  const button = page.getByRole('button', { name: 'Ouvrir le menu' });
  await button.click();
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await expect(drawer.getByRole('link', { name: 'Accueil' })).toBeVisible();
  await checkScreen(page);
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await page.setViewportSize({ width: 1280, height: 740 });
  await expect(drawer).toBeHidden();
  await openMenu(page);
  await expect(page.getByRole('menuitem').first()).toBeFocused();
});

test('never hides the focus behind the bar', async ({ page, request }) => {
  const login = await activeLogin(request);
  await page.goto('/compte');
  await signIn(page, login);
  await expect(page.getByText('Cet appareil', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 400 });
  await page.getByRole('button', { name: /^Déconnecter / }).focus();
  await page.getByLabel('Mot de passe actuel').focus();
  const field = await page.getByLabel('Mot de passe actuel').boundingBox();
  const bar = await page.getByRole('banner').boundingBox();
  expect(field!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
});

test('keeps the same menu and bar on every page', async ({ page, request }) => {
  const login = await activeLogin(request, 'jade.brun');
  await page.setViewportSize({ width: 1280, height: 740 });
  await page.goto('/connexion');
  await signIn(page, login);
  await setUpSecondStep(page);
  await expect(page.locator('.gadia-column')).toBeVisible();
  const links = page.locator('.gadia-column a');
  const addresses = await links.evaluateAll((all) =>
    all.map((link) => link.getAttribute('href')!),
  );
  expect(addresses).toContain('/personnes');
  const measure = () =>
    page
      .locator(
        '.gadia-column, .gadia-column :is(a, .ae-school, .ae-navgroup__label), .gadia-topbar, .gadia-topbar button',
      )
      .evaluateAll((parts) =>
        parts
          .filter((part) => part.checkVisibility())
          .map((part) => {
            const { x, y, width, height } = part.getBoundingClientRect();
            const { fontSize } = getComputedStyle(part);
            return [x, y, width, height, fontSize].join(' ');
          }),
      );
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const expected = await measure();
  for (const address of [...addresses, '/compte', '/acces-refuse']) {
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await measure(), address).toEqual(expected);
  }
});
