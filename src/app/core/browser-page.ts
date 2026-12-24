import { Injectable } from '@angular/core';

/**
 * Loads the page again: nothing that was in memory stays.
 */
@Injectable({ providedIn: 'root' })
export class BrowserPage {
  open(address: string) {
    location.assign(address);
  }

  reload() {
    location.reload();
  }
}
