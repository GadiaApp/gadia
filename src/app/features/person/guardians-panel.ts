import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeBadge, AeButton, AeLink, AeModal } from '@gadia/aether-ui';

import { Response } from '@core/api-client';
import { formatDay } from '@shared/dates';
import { PageSection } from '@shared/page-section';
import { nameOf } from '@shared/person-name';

import { ACCESS_NAMES } from './guardian-access';
import { GuardianForm } from './guardian-form';

type Pupil = Response<'pupils.show'>;
type Guardian = NonNullable<Pupil['guardians']>[number];

/**
 * Who is responsible for a pupil, and what each one can do.
 */
@Component({
  selector: 'gadia-guardians-panel',
  imports: [
    AeBadge,
    AeButton,
    AeLink,
    AeModal,
    GuardianForm,
    PageSection,
    RouterLink,
  ],
  template: `
    <gadia-page-section
      heading="Responsables"
      detail="Ce que chacun peut voir et faire pour cet élève."
    >
      <ul class="flex flex-col gap-4" aria-label="Responsables">
        @for (one of pupil().guardians; track one.id) {
          <li class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 flex-col gap-1">
              <a aeLink [routerLink]="['/personnes', one.id]">{{
                nameOf(one)
              }}</a>
              @if (one.access; as access) {
                <span
                  ><ae-badge
                    [tone]="access === 'none' ? 'danger' : 'neutral'"
                    >{{ names[access] }}</ae-badge
                  ></span
                >
              }
              @if (one.next; as next) {
                <span
                  >À partir du {{ formatDay(next.from) }} :
                  {{ names[next.access] }}</span
                >
              }
              @if (one.isContactHidden) {
                <span class="text-content-muted">Coordonnées masquées</span>
              } @else {
                @for (line of contactOf(one); track $index) {
                  <span class="whitespace-pre-line break-words">{{
                    line
                  }}</span>
                }
              }
            </div>
            @if (canChange()) {
              <button aeButton size="sm" (click)="target.set(one)">
                Changer l’accès<span class="sr-only">
                  de {{ nameOf(one) }}</span
                >
              </button>
            }
          </li>
        } @empty {
          <li class="text-content-muted">Aucun responsable.</li>
        }
      </ul>
      @if (canChange()) {
        <div>
          <button aeButton icon="plus" (click)="target.set('new')">
            Ajouter un responsable
          </button>
        </div>
      }
    </gadia-page-section>
    <ae-modal
      [heading]="heading()"
      [open]="target() !== null"
      (openChange)="$event || target.set(null)"
    >
      @if (target(); as who) {
        <gadia-guardian-form
          [pupil]="pupil()"
          [guardian]="who === 'new' ? null : who"
          (closed)="target.set(null)"
          (saved)="target.set(null); changed.emit()"
        />
      }
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuardiansPanel {
  readonly pupil = input.required<Pupil>();
  readonly canChange = input.required<boolean>();
  readonly changed = output<void>();

  protected readonly names = ACCESS_NAMES;
  protected readonly nameOf = nameOf;
  protected readonly formatDay = formatDay;
  protected readonly target = signal<Guardian | 'new' | null>(null);
  protected readonly heading = computed(() => {
    const target = this.target();
    return target === null || target === 'new'
      ? 'Ajouter un responsable'
      : `Accès de ${nameOf(target)}`;
  });

  protected contactOf({ phone, contactEmail, postalAddress }: Guardian) {
    return [phone, contactEmail, postalAddress].filter(Boolean);
  }
}
