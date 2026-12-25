import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { AeButton } from '@gadia/aether-ui';

import { Course, hasNoTeacher } from './course-texts';
import { Period } from './dates';

/**
 * Opens a course to change it, or to choose who teaches it when nobody does.
 */
@Component({
  selector: 'gadia-course-action',
  imports: [AeButton],
  template: `
    <button
      aeButton
      size="sm"
      [variant]="isMissing() ? 'secondary' : 'quiet'"
      [attr.aria-label]="
        (isMissing() ? 'Choisir un professeur, ' : 'Modifier ') +
        course().subject.name +
        (place() && ', ' + place())
      "
      (click)="opened.emit()"
    >
      {{ isMissing() ? 'Choisir' : 'Modifier' }}
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAction {
  readonly course = input.required<Course>();
  readonly year = input.required<Period>();
  /** Tells apart the same subject of several classes, when the page shows them all */
  readonly place = input('');
  readonly opened = output<void>();

  protected readonly isMissing = computed(() =>
    hasNoTeacher(this.course(), this.year()),
  );
}
