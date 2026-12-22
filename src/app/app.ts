import { Component, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';

import { BRAND } from '@core/brand';

@Component({
  selector: 'gadia-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {
  constructor() {
    inject(Title).setTitle(BRAND.name);
  }
}
