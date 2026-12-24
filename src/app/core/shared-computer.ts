import { Injectable } from '@angular/core';

const KEY = 'gadia-shared-until';

/**
 * One hour, as on the server, and a minute to be sure that the server has closed the session
 */
const IDLE_MS = 61 * 60_000;

/**
 * When a shared computer must forget the person. All the tabs read the same moment, because an
 * activity in one of them keeps the session of the others.
 */
@Injectable({ providedIn: 'root' })
export class SharedComputer {
  start(isShared: boolean) {
    if (isShared) this.postpone();
    else this.stop();
  }

  stop() {
    localStorage.removeItem(KEY);
  }

  /** The server has just seen the person */
  extend() {
    if (localStorage.getItem(KEY)) this.postpone();
  }

  isOver(): boolean {
    const end = localStorage.getItem(KEY);
    return end !== null && Date.now() >= Number(end);
  }

  private postpone() {
    localStorage.setItem(KEY, String(Date.now() + IDLE_MS));
  }
}
