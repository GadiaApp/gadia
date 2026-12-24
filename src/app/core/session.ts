import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map, tap } from 'rxjs';

import { ApiClient, ApiFailure, Response } from './api-client';
import { Api } from './api.types';
import { BrowserPage } from './browser-page';
import { RETURN_KEY } from './return-address';
import { SharedComputer } from './shared-computer';

export type SignedInAccount = Response<'sign_in.show'>;
export const CHANNEL_NAME = 'gadia-session';

const IDLE_CHECK_MS = 30_000;

/** Who is signed in, said to the other tabs */
export interface SessionNews {
  login: string | null;
}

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

  private readonly current = signal<SignedInAccount | null>(null);
  readonly account = this.current.asReadonly();
  private readonly progress = signal<
    'loading' | 'ready' | 'unavailable' | 'leaving'
  >('loading');
  readonly state = this.progress.asReadonly();

  constructor() {
    const ended = this.api.signedOut.subscribe(() => this.expire());
    ended.add(this.api.answered.subscribe(() => this.shared.extend()));
    const watch = () => {
      if (this.current() && this.shared.isOver()) this.leave('/connexion');
    };
    const timer = setInterval(watch, IDLE_CHECK_MS);
    document.addEventListener('visibilitychange', watch);
    this.channel.onmessage = ({ data }: MessageEvent<SessionNews>) => {
      if (data.login !== (this.current()?.login ?? null)) this.page.reload();
    };
    const restored = ({ persisted }: PageTransitionEvent) => {
      if (persisted) this.page.reload();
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

  signOut(): Observable<void> {
    return this.api
      .call('sign_in.sign_out')
      .pipe(map(() => this.leave('/connexion')));
  }

  private open(answer: Observable<SignedInAccount>, isShared: boolean) {
    return answer.pipe(
      tap((account) => {
        this.shared.start(isShared);
        this.current.set(account);
        this.tell(account.login);
      }),
      map(() => undefined),
    );
  }

  private expire() {
    if (!this.current()) return;
    const search = new URLSearchParams({ [RETURN_KEY]: this.router.url });
    this.leave(`/connexion?${search}`);
  }

  /** The pages disappear at once, before the browser has loaded the next one */
  private leave(address: string) {
    this.progress.set('leaving');
    this.shared.stop();
    this.current.set(null);
    this.tell(null);
    this.page.open(address);
  }

  private tell(login: string | null) {
    this.channel.postMessage({ login } satisfies SessionNews);
  }
}
