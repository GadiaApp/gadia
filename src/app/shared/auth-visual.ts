import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { School } from '@core/school';

import { Logo } from './logo';

/**
 * Half of the card that shows where the person is: the school above the drawing of a week.
 * On a phone, only a strip without the drawing.
 */
@Component({
  selector: 'gadia-auth-visual',
  imports: [Logo],
  template: `
    <div class="gadia-visual__name">
      @if (school.identity(); as identity) {
        @if (identity.logo; as logo) {
          <img class="gadia-visual__logo" alt="" [src]="logo" />
        }
        @if (identity.name; as name) {
          <p class="font-display text-heading font-bold">{{ name }}</p>
        } @else if (!identity.logo) {
          <gadia-logo class="h-[3rem]" />
        }
      }
    </div>
    <div class="gadia-week" aria-hidden="true">
      @for (lessons of week; track $index) {
        <div class="gadia-week__day">
          @for (lesson of lessons; track $index) {
            <span [class]="lesson.look" [style.flex-grow]="lesson.hours"></span>
          }
        </div>
      }
    </div>
  `,
  host: { class: 'gadia-visual' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthVisual {
  protected readonly school = inject(School);
  protected readonly week = [
    'a2 b1 -1 c2',
    'c1 a1 -1 b2 a1',
    'b2 c1 -3',
    '-1 a2 -1 c1 b1',
    'a1 b1 -1 a2 -1',
  ].map((day) =>
    day.split(' ').map((lesson) => ({
      look: lesson[0] === '-' ? '' : `is-${lesson[0]}`,
      hours: Number(lesson[1]),
    })),
  );
}
