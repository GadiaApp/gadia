import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

import { BRAND } from './brand';

/**
 * Name of the browser tab: the page first, then the application.
 */
@Injectable({ providedIn: 'root' })
export class TabTitle extends TitleStrategy {
  private readonly tab = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot) {
    const page = this.buildTitle(snapshot);
    this.tab.setTitle(page ? `${page} – ${BRAND.name}` : BRAND.name);
  }
}
