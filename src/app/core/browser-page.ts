import { Injectable } from '@angular/core';

/**
 * What the browser does for the page. Opening an address loads everything again: nothing that
 * was in memory stays.
 */
@Injectable({ providedIn: 'root' })
export class BrowserPage {
  open(address: string) {
    location.assign(address);
  }

  print() {
    print();
  }

  /** Tells whether the browser accepted */
  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  reload() {
    location.reload();
  }
}
