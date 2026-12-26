import { inject, Injectable, signal } from '@angular/core';
import {
  concatMap,
  filter,
  Observable,
  Subject,
  Subscription,
  switchMap,
  take,
  timer,
} from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';

import { describeImportFailure, ShownImport } from './import-texts';
import { Item } from './review-texts';

type Level = 'full' | 'follow' | 'none';

/** Several clicks in a row are sent together */
const PAUSE_MS = 600;
const FIRST_POLL_MS = 500;
const POLL_MS = 1500;

/** Sending the same answers again would not help */
const HOPELESS = ['E_PREVIEW_CHANGED', 'E_DECISION_UNKNOWN', 'E_IMPORT_CLOSED'];

/**
 * The answers of the school to a preview. Gadia compares the files again after each sending: what
 * is answered meanwhile waits here, and is already shown as chosen.
 */
@Injectable()
export class ImportAnswers {
  private readonly api = inject(ApiClient);

  private readonly given = signal<ReadonlyMap<string, string | null>>(
    new Map(),
  );
  private readonly toSend = new Map<string, string | null>();
  private readonly refreshes = new Subject<ShownImport>();
  private readonly losses = new Subject<void>();
  private importId = '';
  private pause: ReturnType<typeof setTimeout> | undefined;
  private work = Subscription.EMPTY;

  /** The import after each new comparison */
  readonly refreshed: Observable<ShownImport> = this.refreshes.asObservable();
  /** The preview has to be read again, with its answers */
  readonly lost: Observable<void> = this.losses.asObservable();
  readonly isBusy = signal(false);
  /** A preview hides the family of whoever asked for it, so nobody else can use it */
  readonly isOfColleague = signal(false);
  readonly problem = signal('');

  open(importId: string) {
    this.importId = importId;
  }

  isColleagues({ code }: ApiFailure) {
    const isTheirs = code === 'E_PREVIEW_OF_COLLEAGUE';
    if (isTheirs) this.isOfColleague.set(true);
    return isTheirs;
  }

  /** What the person has just chosen, or else what the server knows */
  choiceOf({ key }: Item, known: string | null | undefined): string | null {
    const mine = this.given().get(key);
    return mine === undefined ? (known ?? null) : mine;
  }

  answer({ key }: Item, choice: string | null) {
    this.given.update((given) => new Map(given).set(key, choice));
    this.toSend.set(key, choice);
    this.isBusy.set(true);
    clearTimeout(this.pause);
    this.pause = setTimeout(() => this.send(), PAUSE_MS);
  }

  /** Gives this access to all those for whom the file asks for it */
  accept(acceptAccess: Level) {
    if (this.isBusy()) return;
    this.given.update(
      (given) => new Map([...given].filter(([, choice]) => choice !== null)),
    );
    this.isBusy.set(true);
    this.save({ acceptAccess });
  }

  retry() {
    this.send();
  }

  /** What was chosen just before leaving is still sent */
  close() {
    clearTimeout(this.pause);
    if (!this.work.closed || !this.toSend.size) return;
    const params = { id: this.importId };
    const body = { decisions: this.takeAnswers() };
    this.api
      .call('imports.decide', { params, body })
      .subscribe({ error: () => undefined });
  }

  private send() {
    if (!this.work.closed) return;
    if (this.toSend.size) this.save({ decisions: this.takeAnswers() });
    else this.isBusy.set(false);
  }

  private takeAnswers() {
    const decisions = [...this.toSend].map(([key, choice]) => ({
      key,
      choice,
    }));
    this.toSend.clear();
    return decisions;
  }

  private save(body: {
    decisions?: { key: string; choice: string | null }[];
    acceptAccess?: Level;
  }) {
    const params = { id: this.importId };
    this.problem.set('');
    this.work = this.api
      .call('imports.decide', { params, body })
      .pipe(
        switchMap(() => timer(FIRST_POLL_MS, POLL_MS)),
        concatMap(() => this.api.call('imports.state', { params })),
        filter(({ state }) => state !== 'checking'),
        take(1),
        switchMap(() => this.api.call('imports.show', { params })),
      )
      .subscribe({
        next: (shown) => this.receive(shown),
        error: (failure: ApiFailure) => this.fail(failure, body.decisions),
      });
  }

  private receive(shown: ShownImport) {
    this.work.unsubscribe();
    this.refreshes.next(shown);
    if (!this.toSend.size) this.isBusy.set(false);
    else this.send();
  }

  private fail(
    failure: ApiFailure,
    decisions: { key: string; choice: string | null }[] = [],
  ) {
    this.work.unsubscribe();
    if (this.isColleagues(failure)) return;
    this.problem.set(describeImportFailure(failure));
    if (HOPELESS.includes(failure.code)) {
      this.toSend.clear();
      this.given.set(new Map());
      this.isBusy.set(false);
      this.losses.next();
      return;
    }
    for (const { key, choice } of decisions)
      if (!this.toSend.has(key)) this.toSend.set(key, choice);
  }
}
