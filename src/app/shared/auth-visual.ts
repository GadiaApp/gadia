import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Lessons of the drawing: colour of the subject, day, first hour, length.
 */
const LESSONS = [
  [1, 1, 1, 2],
  [4, 1, 3, 1],
  [8, 1, 4, 2],
  [5, 2, 1, 1],
  [2, 2, 2, 1],
  [3, 2, 3, 2],
  [12, 2, 5, 1],
  [7, 3, 1, 1],
  [6, 3, 2, 2],
  [1, 3, 4, 1],
  [2, 4, 1, 1],
  [5, 4, 2, 1],
  [10, 4, 3, 1],
  [4, 4, 4, 2],
  [9, 5, 1, 2],
  [1, 5, 3, 1],
  [7, 5, 5, 1],
];

/**
 * Right half of the pages outside the application: a week of lessons and the present hour. It
 * says nothing, and a narrow screen does without it.
 */
@Component({
  selector: 'gadia-auth-visual',
  template: `
    <div class="gadia-week">
      @for (lesson of lessons; track $index) {
        <span
          [class]="lesson.look"
          [style.grid-column]="lesson.day"
          [style.grid-row]="lesson.hours"
        ></span>
      }
    </div>
    <span class="gadia-now"></span>
  `,
  host: { class: 'gadia-visual', 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthVisual {
  protected readonly lessons = LESSONS.map(([subject, day, start, length]) => ({
    look: `subject-${subject}`,
    day,
    hours: `${start} / span ${length}`,
  }));
}
