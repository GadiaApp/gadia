import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AxeBuilder } from '@axe-core/playwright';
import {
  APIRequestContext,
  expect,
  Page,
  test as base,
} from '@playwright/test';

export const PASSWORD = 'une phrase assez courte';

const ROOT = join(__dirname, '..', '.e2e');
let used = 0;

const STAFF = /School life|Management|Administrator/;

/**
 * Login of a person who needs no second step. Each call gives the next one, so that the
 * refusals of a test do not slow another one down.
 */
export function nextLogin(): string {
  const lines = readFileSync(join(ROOT, 'accounts.txt'), 'utf8').split('\n');
  const logins = lines
    .filter((line) => !STAFF.test(line))
    .flatMap((line) => line.match(/[a-z][a-z-]*\.[a-z][a-z0-9-]*/g) ?? []);
  if (!logins.length) throw new Error('The fictional school has no account');
  return logins[used++ % logins.length];
}

const runCommand = (name: string, login: string) =>
  execFileSync('node', ['ace', name, login], {
    cwd: join(ROOT, 'api'),
    encoding: 'utf8',
  });

/**
 * Gives a new code to an account, as the administrator of the server does.
 */
export function newCode(login: string): string {
  const output = runCommand('account:code', login);
  const code = /Code: (\S+)/.exec(output)?.[1];
  if (!code) throw new Error(`No code in: ${output}`);
  return code;
}

const AGE = `
  import pg from 'pg';
  const [login, days] = process.argv.slice(1);
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_DATABASE } = process.env;
  const client = new pg.Client({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_DATABASE,
  });
  await client.connect();
  const { rowCount } = await client.query(
    "update accounts set recovery_email_verified_at = now() - $2 * interval '1 day' where login = $1",
    [login, Number(days)],
  );
  await client.end();
  if (rowCount !== 1) throw new Error('No account is named ' + login);
`;

/**
 * Makes the recovery address of an account older, instead of waiting.
 */
export function ageRecoveryAddress(login: string, days: number) {
  const program = ['--input-type=module', '--env-file=.env', '-e', AGE];
  execFileSync('node', [...program, login, String(days)], {
    cwd: join(ROOT, 'api'),
  });
}

/**
 * An account ready to sign in with PASSWORD.
 */
export async function activeLogin(
  request: APIRequestContext,
  login = nextLogin(),
) {
  runCommand('account:mfa:remove', login);
  const answer = await request.post('/api/auth/activation', {
    data: { login, code: newCode(login), password: PASSWORD },
  });
  expect(answer.status()).toBe(200);
  await request.post('/api/auth/logout');
  return login;
}

export async function signIn(page: Page, login: string, password = PASSWORD) {
  await page.getByLabel('Identifiant').fill(login);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

export const openMenu = (page: Page) =>
  page.getByRole('button', { name: /^Menu de / }).click();

/** Waits for the end: leaving the page earlier would cut the request */
export async function signOut(page: Page) {
  await openMenu(page);
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await expect(
    page.getByRole('heading', { name: 'Connexion', level: 1 }),
  ).toBeVisible();
}

/**
 * What the application of a phone shows, computed as in RFC 6238. A code is only accepted
 * once: "gap" takes one before or after the present one.
 */
export function phoneCode(secret: string, gap: -1 | 0 | 1) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret.replace(/\s/g, '')]
    .map((letter) => letters.indexOf(letter).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(
    bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / PERIOD) + gap));
  const digest = createHmac('sha1', key).update(counter).digest();
  const value = digest.readUInt32BE(digest[19] & 15) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, '0');
}

const PERIOD = 30_000;
const SHORTEST_REST = 3_000;

/** A timer can end a little before the clock changes period */
const TIMER_MARGIN = 200;

/**
 * The code before the present one, with enough time left to be sent: once the present one
 * changes, it is too old.
 */
async function previousPhoneCode(secret: string) {
  const rest = PERIOD - (Date.now() % PERIOD);
  if (rest < SHORTEST_REST)
    await new Promise((resolve) => setTimeout(resolve, rest + TIMER_MARGIN));
  return phoneCode(secret, -1);
}

/**
 * Follows the page that adds a second step, until the page after it.
 */
export async function setUpSecondStep(page: Page, check = false) {
  const look = () => (check ? checkScreen(page) : undefined);
  await page
    .getByRole('button', { name: 'J’ai une application, commencer' })
    .waitFor();
  await look();
  await page
    .getByRole('button', { name: 'J’ai une application, commencer' })
    .click();
  await expect(page.getByRole('img', { name: /^QR code/ })).toBeVisible();
  await look();
  const secret = (await page.locator('[data-secret]').textContent())!.trim();
  await page.getByLabel('Code à 6 chiffres').focus();
  await page.keyboard.type(await previousPhoneCode(secret));
  await expect(
    page.getByText(/La double authentification est activée/),
  ).toBeVisible();
  await look();
  const backupCodes = await page.locator('[data-print] code').allTextContents();
  expect(backupCodes).toHaveLength(10);
  const kept = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]),
  );
  for (const value of [secret.replace(/\s/g, ''), ...backupCodes])
    expect(kept).not.toContain(value);
  await page.getByText('Je les ai gardés').click();
  await page.getByRole('button', { name: 'Continuer' }).click();
  return { secret, backupCodes };
}

/** In pixels: a longer picture is refused by the browsers */
const LARGEST_PICTURE = 32_767;

/**
 * Checks what a machine can check: accessibility in both themes, nothing wider than the
 * smallest phone, and controls of 44 pixels for a finger.
 */
export async function checkScreen(page: Page) {
  const size = page.viewportSize()!;
  const fullPage = await page.evaluate(
    (largest) =>
      document.documentElement.scrollHeight * devicePixelRatio < largest,
    LARGEST_PICTURE,
  );
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const ends = document
        .getAnimations()
        .filter((one) => one.effect?.getTiming().iterations !== Infinity)
        .map((one) => one.finished.catch(() => null));
      return Promise.all(ends);
    });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const found = violations.map(({ id, nodes }) => [
      id,
      nodes[0].html,
      nodes[0].failureSummary,
    ]);
    expect(found).toEqual([]);
    await test.info().attach(`${await page.title()} ${colorScheme}`, {
      body: await page.screenshot({ fullPage }),
      contentType: 'image/png',
    });
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(
    () =>
      new Promise((drawn) =>
        setTimeout(() => requestAnimationFrame(drawn), 50),
      ),
  );
  const wrong = await page.evaluate(() => {
    const nameOf = (one: Element) =>
      `${one.tagName} ${one.textContent?.trim()}`;
    const shown = [...document.querySelectorAll('body *')].filter((one) =>
      one.checkVisibility(),
    );
    const isWide = (one: Element) => one.getBoundingClientRect().right > 320.5;
    const isSmall = (one: Element) => {
      const target = one.closest('label') ?? one;
      const { width, height } = target.getBoundingClientRect();
      const minimum = matchMedia('(pointer: coarse)').matches ? 44 : 24;
      const isControl = one.matches('button, input, .ae-btn');
      return isControl && width > 1 && height < minimum;
    };
    return {
      wide: shown.filter(isWide).map(nameOf),
      small: shown.filter(isSmall).map(nameOf),
    };
  });
  expect(wrong).toEqual({ wide: [], small: [] });
  await page.setViewportSize(size);
}

/**
 * Every test also fails when the page breaks the security rules of the server, calls another
 * site, or writes a password where it stays.
 */
export const test = base.extend<{ watch: void }>({
  watch: [
    async ({ context, baseURL }, use) => {
      const problems: string[] = [];
      context.on('console', (message) => {
        const text = message.text();
        if (/content.security.policy/i.test(text) || text.includes(PASSWORD))
          problems.push(text);
      });
      context.on('weberror', (error) => problems.push(String(error.error())));
      context.on('request', (request) => {
        const url = request.url();
        if (!url.startsWith(baseURL!) && !/^(data|blob):/.test(url))
          problems.push(`Other site: ${url}`);
      });
      context.on('page', (page) =>
        page.on('framenavigated', (frame) => {
          if (/password|code=/i.test(frame.url())) problems.push(frame.url());
        }),
      );
      await use();
      for (const page of context.pages()) {
        const stored = await page
          .evaluate(() =>
            JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
          )
          .catch(() => '');
        if (stored.includes(PASSWORD)) problems.push(stored);
      }
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
