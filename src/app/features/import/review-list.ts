import {
  ChangeDetectionStrategy,
  Component,
  input,
  TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  AeActions,
  AeBanner,
  AeButton,
  AePagination,
  AeSkeletonRows,
} from '@gadia/aether-ui';

import { ItemPages } from './item-pages';
import { Item } from './review-texts';

/**
 * Waiting, failure and pages around the lines of a preview, that each section draws its own way.
 */
@Component({
  selector: 'gadia-review-list',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AePagination,
    AeSkeletonRows,
    NgTemplateOutlet,
  ],
  template: `
    @if (list().problem()) {
      <ae-banner tone="danger">
        {{ list().problem() }}
        <button aeActions aeButton size="sm" (click)="list().retry()">
          Réessayer
        </button>
      </ae-banner>
    }
    @if (list().items(); as items) {
      <ng-container
        [ngTemplateOutlet]="lines()"
        [ngTemplateOutletContext]="{ $implicit: items }"
      />
    } @else if (!list().problem()) {
      <ae-skeleton-rows [rows]="3" />
    }
    @if (list().pages() > 1 && !folded()) {
      <ae-pagination
        [pages]="list().pages()"
        [page]="list().page()"
        (pageChange)="list().page.set($event)"
      />
    }
  `,
  host: { class: 'flex flex-col gap-2.5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewList {
  readonly list = input.required<ItemPages>();
  /** The pages wait until the whole list is asked for */
  readonly folded = input(false);
  readonly lines = input.required<TemplateRef<{ $implicit: Item[] }>>();
}
