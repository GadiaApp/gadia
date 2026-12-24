import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  viewChild,
} from '@angular/core';
import { AeIconButton } from '@gadia/aether-ui';

import { MainMenu } from './main-menu';

/**
 * The main menu on a narrow screen: a button, and a window that comes from the left. The
 * browser keeps the focus inside and gives it back to the button.
 */
@Component({
  selector: 'gadia-menu-drawer',
  imports: [AeIconButton, MainMenu],
  template: `
    <button
      aeIconButton
      icon="list"
      label="Ouvrir le menu"
      aria-haspopup="dialog"
      (click)="open()"
    ></button>
    <dialog
      #drawer
      class="gadia-drawer"
      aria-label="Menu"
      (click)="closeFrom($event)"
    >
      <div class="gadia-drawer__content">
        <button
          class="self-end"
          aeIconButton
          icon="x"
          label="Fermer le menu"
          (click)="close()"
        ></button>
        <gadia-main-menu />
      </div>
    </dialog>
  `,
  host: { '(window:resize)': 'closeWhenWide()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuDrawer {
  private readonly drawer =
    viewChild.required<ElementRef<HTMLDialogElement>>('drawer');

  protected open() {
    this.drawer().nativeElement.showModal();
  }

  protected close() {
    this.drawer().nativeElement.close();
  }

  /** A click on the dark part belongs to the window itself, a click on a page to its link */
  protected closeFrom({ target }: Event) {
    const isOutside = target === this.drawer().nativeElement;
    if (isOutside || (target as Element).closest('a')) this.close();
  }

  /** The column replaces the drawer, which would keep the page blocked */
  protected closeWhenWide() {
    const { nativeElement } = this.drawer();
    if (nativeElement.open && !nativeElement.checkVisibility()) this.close();
  }
}
