import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowForward, checkmarkCircle, timeOutline } from 'ionicons/icons';
import { I18nService } from '../../../core/i18n/i18n.service';
import { LibraryEntry } from '../../../domain/library/library';
import { formatLastEdited } from '../../format/last-edited';
import { ArtworkPreviewComponent } from '../artwork-preview/artwork-preview.component';
import { categoryVisual } from '../category-visuals';

export type ArtworkCardVariant = 'tile' | 'hero' | 'row';

/**
 * Tarjeta de una ilustración con su progreso real. Abre el editor al tocarla.
 * - `tile`: rejillas y carruseles.
 * - `hero`: destacadas en Inicio.
 * - `row`: listas (Galería), con fecha de última edición.
 */
@Component({
  selector: 'app-artwork-card',
  imports: [RouterLink, IonIcon, ArtworkPreviewComponent],
  template: `
    @let e = entry();
    <a
      [class]="'card is-' + variant() + ' status-' + e.status"
      [routerLink]="['/editor', e.artwork.id]"
      [attr.data-testid]="'artwork-' + e.artwork.id"
      [attr.aria-label]="ariaLabel()"
      [style.--accent]="accent()"
    >
      <span class="media">
        <app-artwork-preview [artworkId]="e.artwork.id" [completedRegions]="e.completedRegions" [fallbackUrl]="e.artwork.thumbnailUrl" />
        @if (variant() !== 'row') {
          <span class="badge" aria-hidden="true">
            @switch (e.status) {
              @case ('completed') {
                <ion-icon name="checkmark-circle"></ion-icon> {{ t().card.completed }}
              }
              @case ('in-progress') {
                {{ percent() }}%
              }
              @default {
                {{ t().card.new }}
              }
            }
          </span>
        }
      </span>
      <span class="body">
        @if (variant() === 'hero' && categoryTitle()) {
          <span class="eyebrow">{{ categoryTitle() }}</span>
        }
        <span class="title">{{ i18n.content(e.artwork.title) }}</span>
        <span class="meta" data-testid="artwork-progress">
          @if (e.status === 'new') {
            @if (e.totalRegions !== null) {
              {{ t().card.size(e.totalRegions, e.colorCount) }}
            } @else {
              {{ t().card.notStarted }}
            }
          } @else {
            {{ t().card.progress(e.completedCount, e.totalRegions, percent()) }}
          }
        </span>
        @if (e.status !== 'new' || variant() === 'row') {
          <span class="bar" aria-hidden="true"><span class="fill" [style.width.%]="percent()"></span></span>
        }
        @if (showDate() && e.updatedAt !== null) {
          <span class="date"><ion-icon name="time-outline" aria-hidden="true"></ion-icon>{{ t().card.edited(lastEdited(e.updatedAt)) }}</span>
        }
        @if (variant() === 'hero') {
          <span class="cta">{{ ctaLabel() }} <ion-icon name="arrow-forward" aria-hidden="true"></ion-icon></span>
        }
      </span>
    </a>
  `,
  styleUrl: './artwork-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArtworkCardComponent {
  readonly entry = input.required<LibraryEntry>();
  readonly variant = input<ArtworkCardVariant>('tile');
  readonly categoryTitle = input<string | null>(null);
  readonly showDate = input(false);

  protected readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  protected readonly percent = computed(() => Math.round(this.entry().progress * 100));
  protected readonly accent = computed(() => categoryVisual(this.entry().artwork.categoryId).color);
  protected readonly ctaLabel = computed(() => {
    switch (this.entry().status) {
      case 'completed':
        return this.t().card.view;
      case 'in-progress':
        return this.t().card.continue;
      default:
        return this.t().card.start;
    }
  });
  protected readonly ariaLabel = computed(() => {
    const e = this.entry();
    const title = this.i18n.content(e.artwork.title);
    switch (e.status) {
      case 'completed':
        return this.t().card.completedLabel(title);
      case 'in-progress':
        return this.t().card.inProgressLabel(title, this.percent());
      default:
        return this.t().card.newLabel(title);
    }
  });

  constructor() {
    addIcons({ checkmarkCircle, arrowForward, timeOutline });
  }

  protected lastEdited(timestamp: number): string {
    return formatLastEdited(timestamp, this.i18n.locale(), this.t().date);
  }
}
