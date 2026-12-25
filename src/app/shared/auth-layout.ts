import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';

import { School } from '@core/school';

import { AuthVisual } from './auth-visual';
import { Logo } from './logo';
import { initialsOf } from './school-brand';

/**
 * Page outside the application: the content on the left, the drawing of a week on the right of a
 * large screen. The school is above the title, or is the title itself. What is marked "below"
 * comes last.
 */
@Component({
  selector: 'gadia-auth-layout',
  imports: [AuthVisual, Logo],
  template: `
    <div class="flex min-h-dvh bg-surface">
      <main
        class="flex min-w-0 flex-[1_1_50%] flex-col items-center justify-center px-6 py-8"
      >
        <div class="flex w-full max-w-[23.75rem] flex-col gap-5">
          <div
            class="flex flex-col items-start gap-5 pb-05"
            [class.invisible]="!school.identity()"
          >
            @if (school.identity(); as identity) {
              @if (identity.logo || identity.name) {
                <span class="ae-school__mark gadia-mark" aria-hidden="true">
                  @if (identity.logo; as logo) {
                    <img alt="" [src]="logo" />
                  } @else {
                    {{ initialsOf(identity.name ?? '') }}
                  }
                </span>
              } @else {
                <gadia-logo class="h-[3rem]" />
              }
            }
            <div class="flex max-w-full flex-col gap-1.5 wrap-anywhere">
              @if (school.identity()?.name; as name) {
                @if (name !== heading()) {
                  <p class="ae-ui ae-muted">{{ name }}</p>
                }
              }
              <h1 class="ae-title">{{ heading() }}</h1>
              @if (lead()) {
                <p class="ae-body ae-muted">{{ lead() }}</p>
              }
            </div>
          </div>
          <ng-content />
          <div class="gadia-below">
            <ng-content select="[below]" />
          </div>
        </div>
      </main>
      <gadia-auth-visual />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayout {
  readonly heading = input.required<string>();
  readonly lead = input<string>();
  protected readonly school = inject(School);
  protected readonly initialsOf = initialsOf;
}
