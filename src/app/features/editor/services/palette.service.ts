import { Injectable, computed, signal } from '@angular/core';
import { ColorId, ColoringColor, ColoringPalette } from '../../../domain/models/artwork.model';

/**
 * Servicio de gestión de colores: paleta numerada de la ilustración y número/color seleccionado.
 * La correspondencia número-color la define cada ilustración y no se puede alterar durante la partida.
 */
@Injectable()
export class PaletteService {
  private readonly paletteSignal = signal<ColoringPalette | null>(null);
  private readonly selectedId = signal<ColorId | null>(null);

  readonly palette = this.paletteSignal.asReadonly();
  readonly colors = computed<readonly ColoringColor[]>(() => this.paletteSignal()?.colors ?? []);
  readonly selectedColorId = this.selectedId.asReadonly();
  readonly selectedColor = computed<ColoringColor | null>(() => {
    const id = this.selectedId();
    return this.colors().find((c) => c.id === id) ?? null;
  });

  /** Carga la paleta de la ilustración y selecciona el color indicado (o el primero). */
  init(palette: ColoringPalette, initialSelection: ColorId | null = null): void {
    this.paletteSignal.set(palette);
    const valid = palette.colors.some((c) => c.id === initialSelection);
    this.selectedId.set(valid ? initialSelection : (palette.colors[0]?.id ?? null));
  }

  /** Selecciona un número/color de la paleta. Ignora IDs que no pertenecen a la paleta. */
  select(colorId: ColorId): boolean {
    if (!this.colors().some((c) => c.id === colorId)) {
      return false;
    }
    this.selectedId.set(colorId);
    return true;
  }

  selectByNumber(number: number): boolean {
    const color = this.colors().find((c) => c.number === number);
    return color ? this.select(color.id) : false;
  }
}
