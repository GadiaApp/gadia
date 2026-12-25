import {
  computed,
  DestroyRef,
  Injectable,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, Observable, catchError, exhaustMap, map, tap } from 'rxjs';

import { ApiClient, ApiFailure, Response } from './api-client';
import { Api } from './api.types';
import { BrowserPage } from './browser-page';
import { EXPIRED_KEY, RETURN_KEY, returnAddressFrom } from './return-address';
import { SharedComputer } from './shared-computer';

type OpenSession = Response<'sign_in.show'>;
export type SignedInAccount = Extract<OpenSession, { step: 'done' }>;
export const CHANNEL_NAME = 'gadia-session';

const IDLE_CHECK_MS = 30_000;

/** Who is signed in, or the step that is missing, said to the other tabs */
export interface SessionNews {
  login: string | null;
}

const nameOf = (session: OpenSession | null) =>
  session?.step === 'done' ? session.login : (session?.step ?? null);

/**
 * The person signed in on this browser. The cookie cannot be read here: only the API knows.
 * Each end of session loads the page again, so that nothing of this person stays in memory.
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(ApiClient);
  private readonly page = inject(BrowserPage);
  private readonly router = inject(Router);
  private readonly shared = inject(SharedComputer);
  private readonly channel = new BroadcastChannel(CHANNEL_NAME);

  private readonly current = signal<OpenSession | null>(null);

  /** Null without any session */
  readonly step = computed(() => this.current()?.step ?? null);

  /** Only known once every step is done */
  readonly account = computed<SignedInAccount | null>(() => {
    const session = this.current();
    return session?.step === 'done' ? session : null;
  });
  private readonly progress = signal<
    'loading' | 'ready' | 'unavailable' | 'leaving'
  >('loading');
  readonly state = this.progress.asReadonly();

  constructor() {
    const ended = this.api.signedOut.subscribe(() => this.expire());
    ended.add(this.api.stepMissing.subscribe(() => this.startAgain()));
    ended.add(
      this.api.rightMissing
        .pipe(exhaustMap(() => this.refresh().pipe(catchError(() => EMPTY))))
        .subscribe(),
    );
    ended.add(this.api.answered.subscribe(() => this.shared.extend()));
    const watch = () => {
      if (this.current() && this.shared.isOver()) this.hide('/connexion');
    };
    const timer = setInterval(watch, IDLE_CHECK_MS);
    document.addEventListener('visibilitychange', watch);
    this.channel.onmessage = ({ data }: MessageEvent<SessionNews>) => {
      if (data.login !== nameOf(this.current())) this.startAgain();
    };
    const restored = ({ persisted }: PageTransitionEvent) => {
      if (persisted) this.startAgain();
    };
    window.addEventListener('pageshow', restored);
    inject(DestroyRef).onDestroy(() => {
      ended.unsubscribe();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', watch);
      this.channel.close();
      window.removeEventListener('pageshow', restored);
    });
  }

  /** Asks who is signed in. Without an answer, nobody is sent to the sign-in page. */
  load() {
    if (this.shared.isOver()) this.closeForgotten();
    else this.identify();
  }

  /**
   * The hour of a shared computer is over, but the server may count it differently: it closes
   * the session before anything is shown. Without its answer, nothing is.
   */
  private closeForgotten() {
    this.api.call('sign_in.sign_out').subscribe({
      next: () => {
        this.shared.stop();
        this.identify();
      },
      error: () => this.progress.set('unavailable'),
    });
  }

  private identify() {
    this.api.call('sign_in.show').subscribe({
      next: (account) => {
        this.current.set(account);
        this.progress.set('ready');
      },
      error: ({ code }: ApiFailure) =>
        this.progress.set(code === 'E_SIGNED_OUT' ? 'ready' : 'unavailable'),
    });
  }

  signIn(input: Api['sign_in.sign_in']['body']): Observable<void> {
    const answer = this.api.call('sign_in.sign_in', { body: input });
    return this.open(answer, input.isShared === true);
  }

  activate(input: Api['activation.activate']['body']): Observable<void> {
    const answer = this.api.call('activation.activate', { body: input });
    return this.open(answer, input.isShared === true);
  }

  resetPassword(input: Api['password_reset.reset']['body']): Observable<void> {
    const answer = this.api.call('password_reset.reset', { body: input });
    return this.open(answer, input.isShared === true);
  }

  /** The hour of a shared computer has already started, with the password */
  enterCode(code: string): Observable<void> {
    const answer = this.api.call('second_step.enter', { body: { code } });
    return this.keep(answer);
  }

  /** Reads the session again, once a missing step has been done */
  refresh(): Observable<void> {
    return this.keep(this.api.call('sign_in.show'));
  }

  signOut(): Observable<void> {
    return this.api
      .call('sign_in.sign_out')
      .pipe(map(() => this.leave('/connexion')));
  }

  private open(answer: Observable<OpenSession>, isShared: boolean) {
    return this.keep(answer.pipe(tap(() => this.shared.start(isShared))));
  }

  private keep(answer: Observable<OpenSession>): Observable<void> {
    return answer.pipe(
      tap((session) => {
        this.current.set(session);
        this.tell(nameOf(session));
      }),
      map(() => undefined),
    );
  }

  /**
   * The session is no longer the one shown, or misses a second step: the page empties at once,
   * then loads again
   */
  private startAgain() {
    this.progress.set('leaving');
    this.page.reload();
  }

  private expire() {
    const step = this.step();
    if (!step) return;
    const search = new URLSearchParams({
      [RETURN_KEY]: returnAddressFrom(this.router.url),
    });
    if (step === 'code') search.set(EXPIRED_KEY, 'oui');
    this.leave(`/connexion?${search}`);
  }

  private leave(address: string) {
    this.shared.stop();
    this.hide(address);
  }

  /** The pages disappear at once, before the browser has loaded the next one */
  private hide(address: string) {
    this.progress.set('leaving');
    this.current.set(null);
    this.tell(null);
    this.page.open(address);
  }

  private tell(login: string | null) {
    this.channel.postMessage({ login } satisfies SessionNews);
  }
}
