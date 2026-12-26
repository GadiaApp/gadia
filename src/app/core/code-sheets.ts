import { Injectable, computed, inject, signal } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AeToaster } from '@gadia/aether-ui';
import { Subscription } from 'rxjs';

import { ApiClient, ApiFailure, Response } from './api-client';
import { BrowserPage } from './browser-page';
import { Proof } from './proof';

/** What the lists and the page of a person both know */
export type Person = Pick<
  Response<'people.index'>['people'][number],
  'id' | 'firstName' | 'lastName' | 'roles' | 'account'
>;
export type Sheet = Response<'accounts.issue_codes'>[number];

/** The API accepts no more people at once */
const BATCH = 200;

const inFrench = new Intl.Collator('fr', { numeric: true });
const compare = (one: Sheet, two: Sheet) =>
  inFrench.compare(one.classes[0] ?? '', two.classes[0] ?? '') ||
  inFrench.compare(one.lastName, two.lastName) ||
  inFrench.compare(one.firstName, two.firstName);

/**
 * The codes just made, until they are printed. They only live here, in memory: the API cannot
 * give them again, and nothing is written in the browser.
 */
@Injectable({ providedIn: 'root' })
export class CodeSheets {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly received = signal<Sheet[]>([]);
  private readonly waiting = signal<Person[]>([]);
  private pending = Subscription.EMPTY;

  /** The year whose classes sort the sheets, when it is not the current one */
  private yearId: string | null = null;

  /** By class, then by name, as they are given out */
  readonly sheets = computed(() => [...this.received()].sort(compare));

  /** People who have no code yet */
  readonly missing = this.waiting.asReadonly();
  readonly isSending = signal(false);
  readonly failure = signal<ApiFailure | null>(null);

  /** The person who stops the others */
  readonly culprit = computed(() => {
    const id = this.failure()?.personId;
    return this.waiting().find((person) => person.id === id) ?? null;
  });
  readonly areAwaited = computed(
    () => this.isSending() || this.received().length > 0,
  );

  constructor() {
    inject(BrowserPage).confirmLeaving(() => this.areAwaited());
  }

  /** The page of the sheets asks for the codes, once it is open */
  prepare(people: Person[], yearId: string | null = null) {
    this.forget();
    this.yearId = yearId;
    this.waiting.set(people);
  }

  /** Asks for the codes that are still missing */
  send() {
    if (this.isSending()) return;
    const batch = this.waiting().slice(0, BATCH);
    this.failure.set(null);
    if (!batch.length) return;
    this.isSending.set(true);
    const personIds = batch.map(({ id }) => id);
    const call = this.api.call('accounts.issue_codes', {
      body: { personIds, ...(this.yearId && { yearId: this.yearId }) },
    });
    let isDone = false;
    this.pending = this.proof.before(call).subscribe({
      next: (sheets) => {
        isDone = true;
        this.received.update((known) => [...known, ...sheets]);
        this.waiting.update((people) => people.slice(batch.length));
      },
      error: (failure: ApiFailure) => {
        this.isSending.set(false);
        this.failure.set(failure);
      },
      complete: () => {
        this.isSending.set(false);
        if (isDone) this.send();
      },
    });
  }

  leaveOut(id: string) {
    this.waiting.update((people) => people.filter((one) => one.id !== id));
    this.send();
  }

  forget() {
    this.pending.unsubscribe();
    this.isSending.set(false);
    this.received.set([]);
    this.waiting.set([]);
    this.failure.set(null);
  }
}

export const codeSheetsGuard: CanDeactivateFn<unknown> = () => {
  const sheets = inject(CodeSheets);
  if (sheets.areAwaited()) {
    inject(AeToaster).show(
      'Imprimez d’abord les feuilles : les codes ne seront plus affichés.',
      { tone: 'danger' },
    );
    return false;
  }
  sheets.forget();
  return true;
};
