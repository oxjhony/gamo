import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowForward, checkmarkCircle, timeOutline } from 'ionicons/icons';
import { LibraryEntry } from '../../../domain/library/library';
import { LastEditedPipe } from '../../format/last-edited';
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
  imports: [RouterLink, IonIcon, ArtworkPreviewComponent, LastEditedPipe],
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
                <ion-icon name="checkmark-circle"></ion-icon> Terminado
              }
              @case ('in-progress') {
                {{ percent() }}%
              }
              @default {
                Nuevo
              }
            }
          </span>
        }
      </span>
      <span class="body">
        @if (variant() === 'hero' && categoryTitle()) {
          <span class="eyebrow">{{ categoryTitle() }}</span>
        }
        <span class="title">{{ e.artwork.title }}</span>
        <span class="meta" data-testid="artwork-progress">
          @if (e.status === 'new') {
            @if (e.totalRegions !== null) {
              {{ e.totalRegions }} regiones@if (e.colorCount !== null) { · {{ e.colorCount }} colores}
            } @else {
              Sin empezar
            }
          } @else {
            {{ e.completedCount }}/{{ e.totalRegions }} regiones · {{ percent() }}%
          }
        </span>
        @if (e.status !== 'new' || variant() === 'row') {
          <span class="bar" aria-hidden="true"><span class="fill" [style.width.%]="percent()"></span></span>
        }
        @if (showDate() && e.updatedAt !== null) {
          <span class="date"><ion-icon name="time-outline" aria-hidden="true"></ion-icon>Editado {{ e.updatedAt | lastEdited }}</span>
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

  protected readonly percent = computed(() => Math.round(this.entry().progress * 100));
  protected readonly accent = computed(() => categoryVisual(this.entry().artwork.categoryId).color);
  protected readonly ctaLabel = computed(() => {
    switch (this.entry().status) {
      case 'completed':
        return 'Ver';
      case 'in-progress':
        return 'Continuar';
      default:
        return 'Empezar';
    }
  });
  protected readonly ariaLabel = computed(() => {
    const e = this.entry();
    switch (e.status) {
      case 'completed':
        return `${e.artwork.title}, terminado`;
      case 'in-progress':
        return `${e.artwork.title}, ${this.percent()}% completado`;
      default:
        return `${e.artwork.title}, sin empezar`;
    }
  });

  constructor() {
    addIcons({ checkmarkCircle, arrowForward, timeOutline });
  }
}
