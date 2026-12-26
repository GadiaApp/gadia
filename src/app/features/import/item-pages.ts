import { effect, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';

import { ImportAnswers } from './import-answers';
import { describeImportFailure } from './import-texts';
import { Item, ItemAction, ItemSubject } from './review-texts';

const PER_PAGE = 50;

export interface ItemQuery {
  importId: string;
  /** Changes with the preview: its lines are read again */
  version: string | null;
  action: ItemAction;
  subject?: ItemSubject;
}

/**
 * Some lines of a preview, page by page. The former ones stay until the next ones arrive, so that
 * the page does not jump. To create inside a component.
 */
export class ItemPages {
  private readonly api = inject(ApiClient);
  private readonly answers = inject(ImportAnswers);
  private reading = Subscription.EMPTY;

  readonly page = signal(1);
  readonly pages = signal(1);
  readonly total = signal(0);
  readonly items = signal<Item[] | null>(null);
  readonly problem = signal('');

  /** Nothing is read while the query is null */
  constructor(private readonly query: () => ItemQuery | null) {
    effect((onCleanup) => {
      const wanted = this.query();
      const page = this.page();
      if (wanted) untracked(() => this.read(wanted, page));
      onCleanup(() => this.reading.unsubscribe());
    });
  }

  retry() {
    const wanted = this.query();
    if (wanted) this.read(wanted, this.page());
  }

  private read({ importId, action, subject }: ItemQuery, page: number) {
    this.reading.unsubscribe();
    const query = { action, ...(subject && { subject }), page };
    this.reading = this.api
      .call('imports.items', { params: { id: importId }, query })
      .subscribe({
        next: ({ items, total }) => {
          const pages = Math.max(1, Math.ceil(total / PER_PAGE));
          this.problem.set('');
          this.total.set(total);
          this.pages.set(pages);
          if (page > pages) this.page.set(pages);
          else this.items.set(items);
        },
        error: (failure: ApiFailure) => {
          if (!this.answers.isColleagues(failure))
            this.problem.set(describeImportFailure(failure));
        },
      });
  }
}
