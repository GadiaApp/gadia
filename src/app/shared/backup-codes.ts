import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { AeButton, AeToaster } from '@gadia/aether-ui';

import { BrowserPage } from '@core/browser-page';

/**
 * The only time these codes are shown. They stay in memory, nowhere else.
 */
@Component({
  selector: 'gadia-backup-codes',
  imports: [AeButton],
  template: `
    <div data-print class="flex flex-col gap-3">
      <p>
        <strong>Codes de secours de Gadia.</strong> Chacun remplace une fois le
        code du téléphone.
      </p>
      <ul class="grid grid-cols-2 gap-2 text-center">
        @for (code of codes(); track code) {
          <li>
            <code>{{ code }}</code>
          </li>
        }
      </ul>
    </div>
    <div class="flex flex-wrap gap-3">
      <button aeButton type="button" (click)="copy()">Copier les codes</button>
      <button aeButton type="button" (click)="page.print()">Imprimer</button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-5' },
})
export class BackupCodes {
  protected readonly page = inject(BrowserPage);
  private readonly toaster = inject(AeToaster);
  readonly codes = input.required<string[]>();

  protected async copy() {
    const isCopied = await this.page.copy(this.codes().join('\n'));
    if (isCopied) this.toaster.show('Codes copiés');
    else
      this.toaster.show(
        'La copie est refusée. Recopiez ou imprimez les codes.',
        {
          tone: 'danger',
        },
      );
  }
}
