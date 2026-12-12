import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmark } from 'ionicons/icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { contrastingInk } from '../../../../domain/color/color';
import { ColorProgress } from '../../../../domain/coloring-engine/coloring-engine';
import { ColorId, HexColor } from '../../../../domain/models/artwork.model';

/** Aviso para llamar la atención sobre un número (p. ej. el que necesita la región tocada). */
export interface PaletteAttention {
  readonly colorId: ColorId;
  /** Cambia en cada aviso para reiniciar la animación aunque sea el mismo color. */
  readonly nonce: number;
}

/**
 * Paleta numerada: cada color con su número y las regiones que le faltan.
 * Estados visuales: pendiente, seleccionado y completado.
 */
@Component({
  selector: 'app-palette-bar',
  imports: [IonIcon],
  templateUrl: './palette-bar.component.html',
  styleUrl: './palette-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaletteBarComponent {
  readonly items = input.required<readonly ColorProgress[]>();
  readonly selectedId = input<ColorId | null>(null);
  readonly attention = input<PaletteAttention | null>(null);
  readonly colorSelect = output<ColorId>();

  private readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    addIcons({ checkmark });

    // Lleva a la vista el color seleccionado o el que reclama atención.
    effect(() => {
      const id = this.attention()?.colorId ?? this.selectedId();
      if (!id) {
        return;
      }
      const el = this.host.nativeElement.querySelector<HTMLElement>(`[data-color-id="${id}"]`);
      el?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      if (this.attention()?.colorId === id && el && typeof el.animate === 'function') {
        el.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
          { duration: 420, easing: 'ease-out' },
        );
      }
    });
  }

  ink(color: HexColor): HexColor {
    return contrastingInk(color);
  }

  label(item: ColorProgress): string {
    const t = this.t().palette;
    const name = item.color.name ? ` (${this.i18n.content(item.color.name)})` : '';
    const color = t.number(item.color.number) + name;
    return item.isCompleted
      ? t.completedLabel(color)
      : t.pendingLabel(color, item.remaining, item.total);
  }
}
