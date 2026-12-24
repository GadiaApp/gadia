import { ChangeDetectionStrategy, Component } from '@angular/core';

import { BRAND } from '@core/brand';

/**
 * Logo of the application, where no school is named. Its letters take the colour of the text,
 * and the page that shows it gives its height.
 */
@Component({
  selector: 'gadia-logo',
  templateUrl: './logo.svg',
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logo {
  protected readonly name = BRAND.name;
}
