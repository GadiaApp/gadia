import { execFileSync } from 'node:child_process';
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

/**
 * Login of a person of the fictional school. Each call gives the next one, so that the
 * refusals of a test do not slow another one down.
 */
export function nextLogin(): string {
  const logins = readFileSync(join(ROOT, 'accounts.txt'), 'utf8').match(
    /[a-z][a-z-]*\.[a-z][a-z0-9-]*/g,
  );
  if (!logins) throw new Error('The fictional school has no account');
  return logins[used++ % logins.length];
}

/**
 * Gives a new code to an account, as the administrator of the server does.
 */
export function newCode(login: string): string {
  const output = execFileSync('node', ['ace', 'account:code', login], {
    cwd: join(ROOT, 'api'),
    encoding: 'utf8',
  });
  const code = /Code: (\S+)/.exec(output)?.[1];
  if (!code) throw new Error(`No code in: ${output}`);
  return code;
}

/**
 * An account ready to sign in with PASSWORD.
 */
export async function activeLogin(request: APIRequestContext) {
  const login = nextLogin();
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

/**
 * Checks what a machine can check: accessibility in both themes, nothing wider than the
 * smallest phone, and controls of 44 pixels for a finger.
 */
export async function checkScreen(page: Page) {
  const size = page.viewportSize()!;
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
    await test.info().attach(`${await page.title()} ${colorScheme}`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    });
  }
  await page.setViewportSize({ width: 320, height: 700 });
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
