import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { AeAppearance, AeIconButton } from '@gadia/aether-ui';

/**
 * Goes from light to dark and back. The page of the account can follow the device again.
 */
@Component({
  selector: 'gadia-theme-button',
  imports: [AeIconButton],
  template: `
    <button
      aeIconButton
      [icon]="isDark() ? 'sun' : 'moon'"
      [label]="isDark() ? 'Passer au thème clair' : 'Passer au thème sombre'"
      (click)="appearance.theme.set(isDark() ? 'light' : 'dark')"
    ></button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeButton {
  protected readonly appearance = inject(AeAppearance);
  private readonly device = matchMedia('(prefers-color-scheme: dark)');
  private readonly isDeviceDark = signal(this.device.matches);
  protected readonly isDark = computed(() => {
    const theme = this.appearance.theme();
    return theme === 'system' ? this.isDeviceDark() : theme === 'dark';
  });

  constructor() {
    const follow = () => this.isDeviceDark.set(this.device.matches);
    this.device.addEventListener('change', follow);
    inject(DestroyRef).onDestroy(() =>
      this.device.removeEventListener('change', follow),
    );
  }
}
