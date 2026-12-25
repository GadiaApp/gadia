import { Injectable, signal } from '@angular/core';

/**
 * The name typed in the list of people, found again when coming back to it. Only in memory: in
 * the address, it would stay in the history of a shared computer.
 */
@Injectable({ providedIn: 'root' })
export class NameKept {
  readonly text = signal('');
}
