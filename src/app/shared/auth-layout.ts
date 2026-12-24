import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { AuthVisual } from './auth-visual';

/**
 * Page outside the application: one wide card, the school on the left and the content on the
 * right. What is marked "below" comes last, after a line.
 */
@Component({
  selector: 'gadia-auth-layout',
  imports: [AuthVisual],
  template: `
    <main class="flex min-h-dvh items-center justify-center p-4 md:p-6">
      <div
        class="grid w-full max-w-[56rem] overflow-hidden rounded-surface border border-border bg-surface shadow-raised md:min-h-[36rem] md:grid-cols-2"
      >
        <gadia-auth-visual />
        <div
          class="flex min-w-0 flex-col justify-center gap-5 px-5 py-6 md:p-8"
        >
          <h1 class="font-display text-heading font-bold">{{ heading() }}</h1>
          <ng-content />
          <div class="gadia-below">
            <ng-content select="[below]" />
          </div>
        </div>
      </div>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayout {
  readonly heading = input.required<string>();
}
