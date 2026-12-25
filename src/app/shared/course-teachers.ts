import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { AeIcon } from '@gadia/aether-ui';

import { Course, describeTeachers, hasNoTeacher } from './course-texts';
import { Period } from './dates';

/**
 * Who teaches a course, or the warning that nobody does.
 */
@Component({
  selector: 'gadia-course-teachers',
  imports: [AeIcon],
  template: `
    @if (year()) {
      @if (isMissing()) {
        <span class="gadia-warning"
          ><ae-icon name="warning" />Sans professeur</span
        >
      }
      @if (team()?.whole; as names) {
        <span class="block">{{ names }}</span>
      }
      @for (line of team()?.others; track line) {
        <span class="ae-small ae-muted flex items-center gap-1.5"
          ><ae-icon name="user-switch" size="sm" />{{ line }}</span
        >
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseTeachers {
  readonly course = input.required<Course>();
  readonly year = input.required<Period | null>();

  protected readonly team = computed(() => {
    const year = this.year();
    return year && describeTeachers(this.course(), year);
  });
  protected readonly isMissing = computed(() => {
    const year = this.year();
    return !!year && hasNoTeacher(this.course(), year);
  });
}
