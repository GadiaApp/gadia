import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { BRAND } from '@core/brand';

/**
 * Page of somebody who is not signed in: one narrow card.
 */
@Component({
  selector: 'gadia-auth-layout',
  template: `
    <main
      class="mx-auto flex min-h-dvh max-w-[28rem] flex-col justify-center gap-6 px-4 py-6"
    >
      <p class="text-center font-display text-heading font-bold">{{ name }}</p>
      <div class="ae-card gap-5">
        <h1 class="font-display text-heading font-bold">{{ heading() }}</h1>
        <ng-content />
      </div>
      <ng-content select="[below]" />
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayout {
  readonly heading = input.required<string>();
  protected readonly name = BRAND.name;
}
