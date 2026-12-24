import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { encode } from 'uqr';

/**
 * Drawn here, never by another site: the address contains the secret. Black on white in both
 * themes, or some phones cannot read it.
 */
@Component({
  selector: 'gadia-qr-code',
  template: `
    <svg
      role="img"
      aria-label="QR code à scanner avec votre application"
      class="mx-auto block w-full max-w-[14rem]"
      shape-rendering="crispEdges"
      [attr.viewBox]="'0 0 ' + drawing().size + ' ' + drawing().size"
    >
      <rect width="100%" height="100%" fill="#fff" />
      <path fill="#000" [attr.d]="drawing().path" />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QrCode {
  readonly text = input.required<string>();

  protected readonly drawing = computed(() => {
    const { data, size } = encode(this.text(), { ecc: 'M', border: 4 });
    const path = data.flatMap((row, y) =>
      row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : '')),
    );
    return { size, path: path.join('') };
  });
}
