import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Part of a page of settings: its title and what it is for on the left, its card on the right.
 */
@Component({
  selector: 'gadia-page-section',
  template: `
    <section
      class="grid gap-4 border-t border-border pt-6 lg:grid-cols-3 lg:gap-6"
    >
      <div class="flex flex-col gap-2">
        <h2 class="font-display text-subheading font-bold">{{ heading() }}</h2>
        @if (detail()) {
          <p class="text-content-muted">{{ detail() }}</p>
        }
      </div>
      <div class="ae-card lg:col-span-2"><ng-content /></div>
    </section>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageSection {
  readonly heading = input.required<string>();
  readonly detail = input<string>();
}
