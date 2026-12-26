import type { Page } from '@playwright/test';
import {
  activeLogin,
  checkScreen,
  expect,
  setUpSecondStep,
  signIn,
  test,
} from './school';

/** Calls the API from the page, with the session of the person signed in */
const callApi = (page: Page, method: string, url: string, body?: object) =>
  page.evaluate(
    async (call) => {
      const answer = await fetch(call.url, {
        method: call.method,
        headers: { 'content-type': 'application/json' },
        body: call.body && JSON.stringify(call.body),
      });
      const text = await answer.text();
      if (!answer.ok) throw new Error(`${call.url}: ${text}`);
      return JSON.parse(text).data;
    },
    { method, url, body },
  );

/** Another browser may have created the year to come before */
async function prepareNextYear(page: Page) {
  const years: {
    id: string;
    startsOn: string;
    endsOn: string;
    state: string;
  }[] = await callApi(page, 'GET', '/api/years');
  const current = years.find(({ state }) => state === 'current')!;
  const known = years.find(({ state }) => state === 'upcoming');
  if (known) return { fromId: current.id, nextId: known.id };
  const first = Number(current.endsOn.slice(0, 4));
  const { id } = await callApi(page, 'POST', '/api/years', {
    name: `${first}-${first + 1}`,
    startsOn: `${first}-09-01`,
    endsOn: `${first + 1}-08-31`,
  });
  return { fromId: current.id, nextId: id };
}

test('goes from the classes to the pupils and the courses of one', async ({
  page,
  request,
}) => {
  await page.goto('/classes');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await expect(page.getByRole('heading', { name: 'Seconde' })).toBeVisible();
  await expect(page.getByText(/20 classes, \d+ groupes, /)).toBeVisible();
  await checkScreen(page);

  await page.getByLabel('Type').selectOption('Groupes seulement');
  await expect(page.getByRole('link', { name: /2de B/ })).toHaveCount(0);
  await page.getByLabel('Type').selectOption('Classes et groupes');
  const search = page.getByRole('searchbox');
  await search.fill('rien du tout');
  await expect(page.getByText(/^Aucun résultat pour/)).toBeVisible();
  await checkScreen(page);
  await search.fill('2de b');
  await page.getByRole('link', { name: /2de B/ }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('2de B');
  await expect(page.getByText('Martin Léa').first()).toBeVisible();
  await checkScreen(page);
  await page.getByRole('tab', { name: /^Enseignements/ }).click();
  await expect(page.getByText(/ du 3 au 21 mars/)).toBeVisible();
  await checkScreen(page);
});

test('shows a teacher the classes they teach', async ({ page, request }) => {
  await page.goto('/classes');
  await signIn(page, await activeLogin(request, 'claire.martin'));
  await page.getByRole('link', { name: /2de B/ }).click();
  await expect(page.getByText('Martin Léa').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Martin Léa' })).toHaveCount(0);
  await page.goto('/classes?annee=inconnue&niveau=inconnu');
  await expect(page.getByText('Aucun résultat')).toBeVisible();
});

test('creates a group, fills it, and moves a pupil to another class', async ({
  page,
  request,
}, info) => {
  const name = `Essai ${info.project.name} ${info.retry}`;
  const dialog = page.getByRole('dialog');
  await page.goto('/classes');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);

  await page
    .getByRole('button', { name: 'Créer une classe ou un groupe' })
    .click();
  await dialog.getByLabel('Un groupe').press('Space');
  await dialog.getByLabel('Nom').fill(name);
  await dialog.getByLabel('Niveau du groupe').selectOption('Seconde');
  await checkScreen(page);
  await dialog.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);

  await page.getByRole('button', { name: 'Inscrire des élèves' }).click();
  await dialog
    .getByLabel('Choisir dans une classe')
    .selectOption({ label: '2de C, 30 élèves' });
  const first = dialog.getByRole('checkbox').first();
  await first.press('Space');
  await checkScreen(page);
  await dialog.getByRole('button', { name: 'Inscrire', exact: true }).click();
  await expect(page.getByText(/est maintenant en Essai/)).toBeVisible();

  const box = page.getByRole('main').getByRole('checkbox').last();
  await box.press('Space');
  await checkScreen(page);
  await page.getByRole('button', { name: 'Retirer du groupe' }).click();
  await dialog.getByRole('button', { name: 'Retirer', exact: true }).click();
  await expect(page.getByText('Aucun élève')).toBeVisible();
  await page.getByRole('button', { name: 'Supprimer' }).click();
  await dialog.getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Classes et groupes',
  );

  await page.getByRole('searchbox').fill('2de d');
  await page.getByRole('link', { name: /2de D/ }).click();
  await page.getByRole('main').getByRole('checkbox').last().press('Space');
  await page.getByRole('button', { name: 'Changer de classe' }).click();
  await dialog
    .getByLabel('Nouvelle classe')
    .selectOption({ label: '2de E, 30 élèves' });
  await expect(dialog.getByText('Ce qui va changer')).toBeVisible();
  await checkScreen(page);
  await dialog.getByRole('button', { name: 'Changer de classe' }).click();
  await expect(page.getByText(/est maintenant en 2de E/)).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByText('Le changement est annulé.')).toBeVisible();
});

test('creates a course, gives it to somebody, then deletes it', async ({
  page,
  request,
}) => {
  const panel = page.getByRole('dialog');
  await page.goto('/enseignements');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  await expect(page.getByText(/^\d+ matières/)).toBeVisible();
  await checkScreen(page);

  await page.getByRole('button', { name: 'Durées par niveau' }).click();
  const hours = panel.getByLabel('Anglais, Première');
  await expect(hours).toHaveValue('3');
  await checkScreen(page);
  await hours.fill('2,5');
  await panel.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(/^\d+ enseignements ont changé/)).toBeVisible();
  await page.getByRole('link', { name: 'Anglais' }).click();
  await expect(page.getByText('2 h 30').first()).toBeVisible();
  await page.getByRole('button', { name: 'Durées par niveau' }).click();
  await panel.getByLabel('Anglais, Première').fill('3');
  await panel.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('2 h 30')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Anglais');
  await checkScreen(page);
  await page
    .getByRole('button', { name: 'Ajouter une classe ou un groupe' })
    .click();
  await panel
    .getByLabel('Classes ou groupes concernés')
    .selectOption({ label: '2de F' });
  await panel.getByLabel('Durée par semaine').fill('1,5');
  await checkScreen(page);
  await panel.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('L’enseignement est créé.')).toBeVisible();

  await page
    .getByRole('button', { name: /^Choisir un professeur/ })
    .first()
    .click();
  await panel.getByRole('searchbox').fill('faure');
  await checkScreen(page);
  await panel.getByRole('button', { name: 'Fermer la recherche' }).click();
  await panel.getByRole('button', { name: 'Supprimer' }).click();
  await panel
    .getByRole('button', { name: 'Supprimer cet enseignement' })
    .click();
  await expect(page.getByText('L’enseignement est supprimé.')).toBeVisible();
});

test('creates a subject, changes it, then deletes it', async ({
  page,
  request,
}, { project }) => {
  const name = `Théâtre ${project.name}`;
  await page.goto('/enseignements');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  const panel = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Créer une matière' }).click();
  await panel.getByLabel('Nom de la matière').fill(name);
  await panel.getByRole('radio', { name: 'Magenta' }).check();
  await checkScreen(page);
  await panel.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page.getByText('Aucune classe').first()).toBeVisible();
  await expect(page.getByText('Personne pour le moment.')).toBeVisible();
  await page.getByRole('button', { name: 'Choisir les professeurs' }).click();
  await panel.getByRole('searchbox').fill('hoarau');
  await panel.getByRole('button', { name: /^Hoarau Adèle Enseigne/ }).click();
  await checkScreen(page);
  await panel.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Adèle Hoarau')).toBeVisible();
  await page
    .getByRole('button', { name: 'Ajouter une classe ou un groupe' })
    .click();
  await panel.getByRole('button', { name: 'Ajouter un professeur' }).click();
  await panel.getByRole('button', { name: /^Hoarau Adèle/ }).click();
  await expect(panel.getByText('Titulaire, toute l’année')).toBeVisible();
  await panel.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Modifier la matière' }).click();
  await expect(panel.getByRole('radio', { name: 'Magenta' })).toBeChecked();
  await panel.getByLabel('Abréviation').fill('THE');
  await panel.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Modifier la matière' }).click();
  await expect(panel.getByLabel('Abréviation')).toHaveValue('THE');
  await panel.getByRole('button', { name: 'Supprimer' }).click();
  await panel.getByRole('button', { name: 'Supprimer cette matière' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Enseignements',
  );
  await expect(page.getByRole('link', { name })).toHaveCount(0);
});

test('enrols a whole class for the year to come', async ({
  page,
  request,
}, info) => {
  await page.goto('/classes');
  await signIn(page, await activeLogin(request, 'jade.brun'));
  await setUpSecondStep(page);
  const { fromId, nextId } = await prepareNextYear(page);
  const name = `Rentrée ${info.project.name} ${info.retry}`;
  const { id } = await callApi(page, 'POST', `/api/years/${nextId}/groups`, {
    kind: 'class',
    name,
    levelId: null,
  });
  const copied = await callApi(page, 'POST', `/api/years/${nextId}/copy`, {
    fromId,
    withCourses: true,
  });
  expect(Object.keys(copied).sort()).toEqual(['courses', 'groups']);

  await page.goto(`/classes?annee=${nextId}&voir=eleves`);
  await expect(page.getByLabel('Classe actuelle')).toBeVisible();
  await checkScreen(page);

  await page.goto(`/classes/${id}`);
  await page.getByRole('button', { name: 'Inscrire des élèves' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Classe actuelle').selectOption({ index: 1 });
  await dialog.getByRole('button', { name: /^Cocher les \d+ élèves$/ }).click();
  await checkScreen(page);
  await dialog.getByRole('button', { name: /^Inscrire \d+ élèves$/ }).click();
  await expect(
    page.getByText(new RegExp(`élèves passeront en ${name} le 1er septembre`)),
  ).toBeVisible();
});
