import { afterNextRender, ElementRef, inject, Injector } from '@angular/core';

/**
 * Returns a function that moves the focus once the page has changed, to the first element that
 * matches. Without it, the focus stays on something that is gone: a screen reader says nothing,
 * and the keyboard starts again from the top.
 */
export function injectFocus() {
  const injector = inject(Injector);
  const host: HTMLElement = inject(ElementRef).nativeElement;
  return (selector: string) => {
    const read = () => {
      const target = host.querySelector<HTMLElement>(selector);
      target?.setAttribute('tabindex', '-1');
      target?.focus();
    };
    afterNextRender({ read }, { injector });
  };
}
