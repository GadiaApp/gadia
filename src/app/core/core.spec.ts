import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ApiClient, ApiFailure } from './api-client';
import { BrowserPage } from './browser-page';
import { describeFailure, describePasswordProblem } from './error-messages';
import { readReturnAddress } from './return-address';
import { CHANNEL_NAME, Session } from './session';
import { SharedComputer } from './shared-computer';

const PAUL = {
  step: 'done',
  login: 'paul.martin',
  firstName: 'Paul',
  lastName: 'Martin',
  roles: ['guardian'],
};

/** A call left without an answer fails long after its test, during another one */
const LEFT_OPEN = { error: () => undefined };

describe('core', () => {
  let http: HttpTestingController;
  let page: jasmine.SpyObj<BrowserPage>;

  beforeEach(() => {
    page = jasmine.createSpyObj<BrowserPage>('BrowserPage', ['open', 'reload']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: BrowserPage, useValue: page },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const refuse = (
    url: string,
    status: number,
    code: string,
    headers: Record<string, string> = {},
  ) =>
    http
      .expectOne(url)
      .flush(
        { success: false, error: { status, code, message: 'Refused' } },
        { status, statusText: 'Refused', headers },
      );
  const failureOf = (act: () => void) => {
    let failure: ApiFailure | undefined;
    TestBed.inject(ApiClient)
      .call('my_account.list_sessions')
      .subscribe({ error: (error: ApiFailure) => (failure = error) });
    act();
    return failure;
  };
  const SESSIONS = '/api/account/sessions';

  describe('ApiClient', () => {
    it('gives the data, and writes the address and the search', () => {
      let answer: unknown;
      const api = TestBed.inject(ApiClient);
      api
        .call('my_account.close_session', { params: { id: 'a/b' } })
        .subscribe((data) => (answer = data));
      const request = http.expectOne('/api/account/sessions/a%2Fb');
      expect(request.request.method).toBe('DELETE');
      request.flush({ success: true, data: null });
      expect(answer).toBeNull();
      api
        .call('my_account.list_events', { query: { before: 'x' } })
        .subscribe(LEFT_OPEN);
      http.expectOne('/api/account/events?before=x');
    });

    it('says why the API refuses, and how long to wait', () => {
      const failure = failureOf(() =>
        refuse(SESSIONS, 429, 'E_TOO_MANY_ATTEMPTS', { 'Retry-After': '90' }),
      );
      expect(failure?.kind).toBe('refused');
      expect(failure?.code).toBe('E_TOO_MANY_ATTEMPTS');
      expect(failure?.retryAfter).toBe(90);
    });

    it('is unreachable without the network, or behind another answer', () => {
      const cuts = [
        () => http.expectOne(SESSIONS).error(new ProgressEvent('error')),
        () =>
          http
            .expectOne(SESSIONS)
            .flush('<html></html>', { status: 502, statusText: 'Bad' }),
        () => http.expectOne(SESSIONS).flush(null),
      ];
      for (const cut of cuts) expect(failureOf(cut)?.kind).toBe('unreachable');
    });

    it('stops waiting after 15 seconds', () => {
      jasmine.clock().install();
      try {
        const failure = failureOf(() => {
          jasmine.clock().tick(15_001);
          expect(http.expectOne(SESSIONS).cancelled).toBeTrue();
        });
        expect(failure?.kind).toBe('unreachable');
      } finally {
        jasmine.clock().uninstall();
      }
    });
  });

  describe('Session', () => {
    const start = () => {
      const session = TestBed.inject(Session);
      session.load();
      http.expectOne('/api/auth/session').flush({ success: true, data: PAUL });
      return session;
    };
    const hear = (login: string | null) =>
      new Promise<void>((resolve) => {
        const other = new BroadcastChannel(CHANNEL_NAME);
        other.postMessage({ login });
        setTimeout(() => {
          other.close();
          resolve();
        }, 50);
      });

    it('knows who is signed in', () => {
      const session = start();
      expect(session.account()?.firstName).toBe('Paul');
      expect(session.state()).toBe('ready');
    });

    it('gives no account before the last step', () => {
      const session = TestBed.inject(Session);
      session.load();
      const data = { step: 'setup', firstName: 'Paul' };
      http.expectOne('/api/auth/session').flush({ success: true, data });
      expect(session.step()).toBe('setup');
      expect(session.account()).toBeNull();
    });

    it('does not take a silent server for a signed out person', () => {
      const session = TestBed.inject(Session);
      session.load();
      http.expectOne('/api/auth/session').error(new ProgressEvent('error'));
      expect(session.state()).toBe('unavailable');
      session.load();
      refuse('/api/auth/session', 401, 'E_SIGNED_OUT');
      expect(session.state()).toBe('ready');
      expect(session.account()).toBeNull();
      expect(page.open).not.toHaveBeenCalled();
    });

    it('only ends when the API says that it is over', () => {
      const session = start();
      failureOf(() => refuse(SESSIONS, 401, 'E_WRONG_CREDENTIALS'));
      expect(session.account()).not.toBeNull();
      failureOf(() => refuse(SESSIONS, 401, 'E_SIGNED_OUT'));
      expect(session.account()).toBeNull();
      expect(page.open).toHaveBeenCalledOnceWith('/connexion?retour=%2F');
    });

    it('stays signed in when signing out does not reach the server', () => {
      const session = start();
      session.signOut().subscribe({ error: () => undefined });
      http.expectOne('/api/auth/logout').error(new ProgressEvent('error'));
      expect(session.account()).not.toBeNull();
      session.signOut().subscribe(LEFT_OPEN);
      http.expectOne('/api/auth/logout').flush({ success: true, data: null });
      expect(session.account()).toBeNull();
      expect(page.open).toHaveBeenCalledOnceWith('/connexion');
    });

    it('follows the other tabs', async () => {
      start();
      await hear('paul.martin');
      expect(page.reload).not.toHaveBeenCalled();
      await hear(null);
      expect(page.reload).toHaveBeenCalledTimes(1);
      await hear('lea.petit');
      expect(page.reload).toHaveBeenCalledTimes(2);
    });

    it('leaves a shared computer after an hour without activity', () => {
      jasmine.clock().install().mockDate(new Date('2026-12-24T08:00:00Z'));
      try {
        const session = TestBed.inject(Session);
        const body = { login: 'paul.martin', password: 'x', isShared: true };
        session.signIn(body).subscribe(LEFT_OPEN);
        http.expectOne('/api/auth/login').flush({ success: true, data: PAUL });
        jasmine.clock().tick(50 * 60_000);
        TestBed.inject(ApiClient)
          .call('my_account.list_sessions')
          .subscribe(LEFT_OPEN);
        http.expectOne(SESSIONS).flush({ success: true, data: [] });
        jasmine.clock().tick(59 * 60_000);
        expect(page.open).not.toHaveBeenCalled();
        jasmine.clock().tick(3 * 60_000);
        expect(page.open).toHaveBeenCalledOnceWith('/connexion');
        expect(session.account()).toBeNull();
        expect(TestBed.inject(SharedComputer).isOver()).toBeTrue();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('closes a forgotten session on the server before anything else', () => {
      localStorage.setItem('gadia-shared-until', String(Date.now() - 1));
      const session = TestBed.inject(Session);
      session.load();
      http.expectOne('/api/auth/logout').error(new ProgressEvent('error'));
      expect(session.state()).toBe('unavailable');

      session.load();
      http.expectOne('/api/auth/logout').flush({ success: true, data: null });
      refuse('/api/auth/session', 401, 'E_SIGNED_OUT');
      expect(session.state()).toBe('ready');
      expect(session.account()).toBeNull();
      expect(localStorage.length).toBe(0);
    });

    it('stays on a personal computer', () => {
      jasmine.clock().install().mockDate(new Date('2026-12-24T08:00:00Z'));
      try {
        start();
        jasmine.clock().tick(5 * 3_600_000);
        expect(page.open).not.toHaveBeenCalled();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('tells the other tabs', async () => {
      const session = start();
      const other = new BroadcastChannel(CHANNEL_NAME);
      const news: unknown[] = [];
      other.onmessage = ({ data }) => news.push(data);
      session.signOut().subscribe(LEFT_OPEN);
      http.expectOne('/api/auth/logout').flush({ success: true, data: null });
      await new Promise((resolve) => setTimeout(resolve, 50));
      other.close();
      expect(news).toEqual([{ login: null }]);
    });

    it('asks again when the browser shows a page kept in memory', () => {
      start();
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: false }),
      );
      expect(page.reload).not.toHaveBeenCalled();
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: true }),
      );
      expect(page.reload).toHaveBeenCalled();
    });
  });

  it('only goes back to a page of this application', () => {
    expect(readReturnAddress('/compte?a=1#b')).toBe('/compte?a=1#b');
    const refused = [
      null,
      undefined,
      '',
      'compte',
      'https://x',
      '//x',
      '/\\x',
      '/a\\b',
      '/\t/x',
      'javascript:alert(1)',
      '/connexion?retour=/connexion',
      '/activation',
    ];
    for (const address of refused) expect(readReturnAddress(address)).toBe('/');
  });

  it('describes a failure in French, never with the words of the API', () => {
    const refused = (code: string, wait: number | null = null) =>
      describeFailure(new ApiFailure('refused', code, [], wait));
    expect(describeFailure(new ApiFailure('unreachable'))).toContain(
      'ne répond pas',
    );
    expect(refused('E_TOO_MANY_ATTEMPTS', 61)).toContain('2\u00a0minutes');
    expect(refused('E_TOO_MANY_ATTEMPTS', 20)).toContain('1\u00a0minute.');
    expect(refused('E_TOO_MANY_ATTEMPTS', 82_000)).toContain('23\u00a0heures.');
    expect(refused('E_OTHER')).toBe('Une erreur est survenue. Réessayez.');
    const weak = (rule: string) =>
      describePasswordProblem(
        new ApiFailure('refused', 'E_WEAK_PASSWORD', [
          { field: 'password', rule },
        ]),
      );
    const texts = ['too_short', 'too_long', 'too_common', 'contains_name'].map(
      weak,
    );
    expect(new Set(texts).size).toBe(4);
    expect(describePasswordProblem(new ApiFailure('unreachable'))).toBeNull();
  });
});
