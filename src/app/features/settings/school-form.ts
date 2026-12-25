import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeField,
  AeFileDrop,
  AeFooter,
  AeInput,
  AeModal,
  AeSchool,
  AeToaster,
} from '@gadia/aether-ui';
import { Observable } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { School } from '@core/school';
import { UnsavedWork } from '@core/unsaved-work';
import { PageSection } from '@shared/page-section';
import { initialsOf } from '@shared/school-brand';

const MAX_BYTES = 1024 * 1024;

/** The API accepts these only: an SVG can hold scripts */
const IMAGES = 'image/png,image/jpeg,image/webp';

/** "data:" address: the security rules of the page refuse the "blob:" ones */
const readAsAddress = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/**
 * Name and logo of the school, with what the menu will show.
 */
@Component({
  selector: 'gadia-school-form',
  imports: [
    AeBanner,
    AeButton,
    AeField,
    AeFileDrop,
    AeFooter,
    AeInput,
    AeModal,
    AeSchool,
    PageSection,
  ],
  template: `
    <gadia-page-section
      heading="Nom de l’établissement"
      detail="Il est visible avant la connexion."
    >
      <form
        class="flex flex-col gap-5"
        novalidate
        (submit)="$event.preventDefault(); rename()"
      >
        <ae-field label="Nom" [error]="nameError()">
          <input
            #field
            aeInput
            autocomplete="organization"
            maxlength="100"
            [value]="name()"
            (input)="name.set(field.value)"
          />
        </ae-field>
        <div>
          <button
            aeButton
            variant="primary"
            type="submit"
            [disabled]="!isRenamed()"
            [loading]="sending() === 'name'"
          >
            Enregistrer le nom
          </button>
        </div>
      </form>
    </gadia-page-section>
    <gadia-page-section
      heading="Logo"
      detail="Sans logo, Gadia affiche les initiales de l’établissement."
    >
      <div class="flex flex-col gap-5">
        @if (problem()) {
          <ae-banner tone="danger">{{ problem() }}</ae-banner>
        }
        <div class="flex flex-col gap-2">
          <p class="ae-ui ae-muted">
            {{ picked() ? 'Aperçu, pas encore enregistré' : 'Dans le menu' }}
          </p>
          <ae-school
            [name]="name() || 'Votre établissement'"
            [short]="initialsOf(name())"
            [logo]="logo()"
          />
        </div>
        <ae-file-drop
          label="Choisir une image"
          hint="PNG, JPEG ou WebP, 1 Mo au plus"
          [accept]="images"
          (picked)="pick($event[0])"
          (refused)="refuse()"
        />
        <div class="flex flex-wrap gap-3">
          @if (picked()) {
            <button
              aeButton
              variant="primary"
              [loading]="sending() === 'logo'"
              (click)="sendLogo()"
            >
              Enregistrer le logo
            </button>
            <button aeButton (click)="picked.set(null)">Annuler</button>
          } @else if (school.identity()?.logo) {
            <button aeButton (click)="removing.set(true)">
              Retirer le logo
            </button>
          }
        </div>
      </div>
    </gadia-page-section>
    <ae-modal heading="Retirer le logo" [(open)]="removing">
      <p>
        Gadia affichera les initiales. Pour remettre ce logo, il faudra
        l’envoyer de nouveau.
      </p>
      <ng-container aeFooter>
        <button aeButton (click)="removing.set(false)">Annuler</button>
        <button
          aeButton
          variant="danger"
          [loading]="sending() === 'logo'"
          (click)="removeLogo()"
        >
          Retirer
        </button>
      </ng-container>
    </ae-modal>
  `,
  host: { class: 'flex flex-col gap-6' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SchoolForm {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly toaster = inject(AeToaster);
  private readonly work = inject(UnsavedWork);
  protected readonly school = inject(School);

  protected readonly initialsOf = initialsOf;
  protected readonly images = IMAGES;
  private readonly savedName = computed(
    () => this.school.identity()?.name ?? '',
  );
  protected readonly name = linkedSignal(() => this.savedName());
  protected readonly isRenamed = computed(
    () => this.name().trim() !== this.savedName(),
  );
  protected readonly nameError = signal('');

  protected readonly picked = signal<{ file: File; address: string } | null>(
    null,
  );
  protected readonly logo = computed(
    () => this.picked()?.address ?? this.school.identity()?.logo ?? undefined,
  );
  protected readonly removing = signal(false);
  protected readonly sending = signal<'name' | 'logo' | null>(null);
  protected readonly problem = signal('');

  constructor() {
    effect(() =>
      this.work.exists.set(this.isRenamed() || this.picked() !== null),
    );
    inject(DestroyRef).onDestroy(() => this.work.exists.set(false));
  }

  protected rename() {
    const name = this.name().trim();
    this.nameError.set(name ? '' : 'Écrivez le nom de l’établissement.');
    if (!name || !this.isRenamed()) return;
    const change = this.api.call('school.update', { body: { name } });
    this.send('name', change, 'Nom enregistré.');
  }

  protected async pick(file: File) {
    this.problem.set('');
    if (file.size > MAX_BYTES)
      return this.problem.set('Cette image est trop lourde : 1 Mo au plus.');
    try {
      this.picked.set({ file, address: await readAsAddress(file) });
    } catch {
      this.problem.set(
        'Ce fichier ne peut pas être lu. Choisissez-en un autre.',
      );
    }
  }

  protected refuse() {
    this.problem.set('Choisissez une image PNG, JPEG ou WebP.');
  }

  protected sendLogo() {
    const body = new FormData();
    body.append('logo', this.picked()!.file);
    const change = this.api.call('school.replace_logo', { body });
    this.send('logo', change, 'Logo enregistré.');
  }

  protected removeLogo() {
    this.send('logo', this.api.call('school.remove_logo'), 'Logo retiré.');
  }

  private send(
    what: 'name' | 'logo',
    change: Observable<unknown>,
    message: string,
  ) {
    if (this.sending()) return;
    const fail = what === 'name' ? this.nameError : this.problem;
    this.sending.set(what);
    fail.set('');
    this.proof.before(change).subscribe({
      next: () => {
        if (what === 'logo') this.picked.set(null);
        this.removing.set(false);
        this.toaster.show(message, { tone: 'success' });
        this.school.load();
      },
      error: (failure: ApiFailure) => {
        this.sending.set(null);
        this.removing.set(false);
        fail.set(describeFailure(failure));
      },
      complete: () => this.sending.set(null),
    });
  }
}
