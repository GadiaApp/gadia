import { ChangeDetectionStrategy, Component } from '@angular/core';

import { BRAND } from '@core/brand';

let count = 0;

/**
 * Logo of the application, where no school is named. Its letters take the colour of the text,
 * and the page that shows it gives its height. Each copy names its own gradients: those of a
 * hidden copy paint nothing.
 */
@Component({
  selector: 'gadia-logo',
  templateUrl: './logo.svg',
  host: { class: 'block aspect-[1021/320]' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logo {
  protected readonly name = BRAND.name;
  protected readonly id = `gadia-logo-${count++}`;
}
