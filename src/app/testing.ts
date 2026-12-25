import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { BrowserPage } from '@core/browser-page';

import { App } from './app';
import { appConfig } from './app.config';

export const PAUL = {
  step: 'done',
  login: 'paul.martin',
  firstName: 'Paul',
  lastName: 'Martin',
  roles: ['guardian'],
  actions: ['pupil.identity', 'pupil.record'],
  canLend: false,
};

/**
 * The whole application in a test, with a false API and without any page load.
 */
export class TestApp {
  readonly page = jasmine.createSpyObj<BrowserPage>('BrowserPage', [
    'open',
    'reload',
    'print',
    'ask',
    'copy',
    'confirmLeaving',
  ]);
  school: { name: string | null; logo: string | null; canSendMail: boolean } = {
    name: null,
    logo: null,
    canSendMail: false,
  };
  readonly http: HttpTestingController;
  readonly fixture: ComponentFixture<App>;
  readonly element: HTMLElement;

  constructor() {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        ...appConfig.providers,
        provideHttpClientTesting(),
        { provide: BrowserPage, useValue: this.page },
      ],
    });
    this.http = TestBed.inject(HttpTestingController);
    this.fixture = TestBed.createComponent(App);
    this.element = this.fixture.nativeElement;
    document.body.append(this.element);
    this.fixture.autoDetectChanges();
  }

  /**
   * Lets the page load and draw itself. "whenStable" would also wait for the answers of the
   * API, that only the test gives.
   */
  async settle() {
    for (const request of this.http.match(
      ({ url, method }) => url === '/api/school' && method === 'GET',
    ))
      request.flush({ success: true, data: this.school });
    const router = TestBed.inject(Router);
    do await new Promise((resolve) => setTimeout(resolve, 20));
    while (router.currentNavigation());
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  async answer(url: string, data: unknown) {
    this.http.expectOne(url).flush({ success: true, data });
    await this.settle();
  }

  async refuse(
    url: string,
    status: number,
    code: string,
    more: { rule?: string; wait?: number; needs?: string } = {},
  ) {
    const fields = more.rule ? [{ field: 'password', rule: more.rule }] : [];
    const headers: Record<string, string> = more.wait
      ? { 'Retry-After': String(more.wait) }
      : {};
    this.http.expectOne(url).flush(
      {
        success: false,
        error: {
          status,
          code,
          message: 'Refused',
          fields,
          needs: more.needs,
        },
      },
      { status, statusText: 'Refused', headers },
    );
    await this.settle();
  }

  async cut(url: string) {
    this.http.expectOne(url).error(new ProgressEvent('error'));
    await this.settle();
  }

  text() {
    return (this.element.textContent ?? '').replace(/\s+/g, ' ');
  }

  title() {
    return this.element.querySelector('h1')?.textContent?.trim();
  }

  field(label: string) {
    const found =
      this.element.querySelector(`select[aria-label="${label}"]`) ??
      [...this.element.querySelectorAll('label')].find((one) =>
        one.textContent?.trim().startsWith(label),
      )?.control;
    if (!found) throw new Error(`No field is named ${label}`);
    return found as HTMLInputElement;
  }

  type(label: string, value: string) {
    const input = this.field(label);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  button(name: string) {
    const found = [
      ...this.element.querySelectorAll<HTMLElement>('button, a'),
    ].find(
      (one) =>
        (one.getAttribute('aria-label') ?? one.textContent)?.trim() === name,
    );
    if (!found) throw new Error(`No button is named ${name}`);
    return found;
  }

  async click(name: string) {
    this.button(name).click();
    await this.settle();
  }
}
