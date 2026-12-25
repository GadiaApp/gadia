import { openMailbox } from './mailbox';
import {
  activeLogin,
  ageRecoveryAddress,
  checkScreen,
  expect,
  PASSWORD,
  setUpSecondStep,
  signIn,
  signOut,
  test,
} from './school';

const NEXT = 'une nouvelle phrase courte';
const CODE = 'Code à 6 chiffres';
const heading = (name: string) => ({ name, level: 1 }) as const;

test('chooses another password with a link received by mail', async ({
  page,
  request,
}, { project }) => {
  test.setTimeout(120_000);
  const mailbox = await openMailbox();
  const address = `karim.${project.name}@example.org`;
  try {
    const login = await activeLogin(request, 'karim.picard');
    await page.goto('/compte');
    await signIn(page, login);
    const { backupCodes } = await setUpSecondStep(page);
    await expect(page.getByLabel('Adresse e-mail')).toBeVisible();
    await page.getByLabel('Adresse e-mail').fill(address);
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(
      page.getByText(`Un code est parti à ${address}`),
    ).toBeVisible();
    await checkScreen(page);
    const code = await mailbox.find(address, /(\d{3}\s\d{3})/);
    await expect(page.getByLabel(CODE)).toBeFocused();
    await page.keyboard.type(code.replace(/\s/, ''));
    await expect(page.getByText(/Utilisable à partir du/)).toBeVisible();
    await checkScreen(page);
    await page.goto('/');
    await expect(
      page.getByText('Nouvelle adresse de récupération'),
    ).toBeVisible();
    await checkScreen(page);
    await signOut(page);

    ageRecoveryAddress(login, 8);
    mailbox.clear();
    await page.getByRole('link', { name: 'Mot de passe oublié' }).click();
    await expect(
      page.getByRole('heading', heading('Mot de passe oublié')),
    ).toBeVisible();
    await page.getByLabel('Identifiant').fill(login);
    await page.getByRole('button', { name: 'Recevoir un lien' }).click();
    await expect(page.getByText(/un e-mail\s+vient de partir/)).toBeVisible();
    await checkScreen(page);

    const link = await mailbox.find(
      address,
      /(http\S+\/nouveau-mot-de-passe#\S+)/,
    );
    const token = link.split('#')[1];
    await page.goto(link);
    await expect(
      page.getByRole('heading', heading('Nouveau mot de passe')),
    ).toBeVisible();
    await expect(page).toHaveURL('/nouveau-mot-de-passe');
    const kept = await page.evaluate(() =>
      JSON.stringify([
        { ...localStorage },
        { ...sessionStorage },
        history.state,
        document.documentElement.outerHTML,
      ]),
    );
    expect(kept).not.toContain(token);
    await expect(page.getByText(`compte ${login}`)).toBeVisible();
    await checkScreen(page);
    await page.getByLabel('Nouveau mot de passe').fill(NEXT);
    await page.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expect(
      page.getByRole('heading', heading('Vérification')),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Utiliser un code de secours' })
      .click();
    await page.getByLabel('Code de secours').fill(backupCodes[0]);
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { name: 'Vos accès' }),
    ).toBeVisible();
    await mailbox.find(address, /(mot de passe[^.]*chang)/i);
    await signOut(page);

    await page.goto(link);
    await expect(page.getByText(/Ce lien ne marche plus/)).toBeVisible();
    await checkScreen(page);
    await page.getByRole('link', { name: 'Demander un autre lien' }).click();
    await expect(
      page.getByRole('heading', heading('Mot de passe oublié')),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Revenir à la connexion' }).click();
    await expect(
      page.getByRole('button', { name: 'Se connecter' }),
    ).toBeVisible();
    await signIn(page, login, PASSWORD);
    await expect(
      page.getByText('Identifiant ou mot de passe incorrect.'),
    ).toBeVisible();
  } finally {
    mailbox.close();
  }
});
