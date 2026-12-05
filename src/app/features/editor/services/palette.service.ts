import { Injectable, computed, inject, signal } from '@angular/core';
import { PALETTE_REPOSITORY } from '../../../core/persistence/persistence.tokens';
import { normalizeHex } from '../../../domain/color/color';
import { HexColor } from '../../../domain/models/artwork.model';

/**
 * Servicio de gestión de colores: paleta de la ilustración más los colores
 * personalizados del usuario (persistidos y comunes a todas las ilustraciones).
 */
@Injectable()
export class PaletteService {
  private readonly repository = inject(PALETTE_REPOSITORY);

  private readonly baseColors = signal<readonly HexColor[]>([]);
  private readonly customColors = signal<readonly HexColor[]>([]);
  private readonly selectedColor = signal<HexColor>('#000000');

  /** Paleta visible: colores de la ilustración y después los personalizados, sin repetidos. */
  readonly colors = computed<readonly HexColor[]>(() => {
    const result: HexColor[] = [...this.baseColors()];
    for (const c of this.customColors()) {
      if (!result.includes(c)) {
        result.push(c);
      }
    }
    return result;
  });
  readonly selected = this.selectedColor.asReadonly();

  async init(palette: readonly HexColor[]): Promise<void> {
    const base = palette.map(normalizeHex);
    this.baseColors.set(base);
    try {
      this.customColors.set(await this.repository.listCustomColors());
    } catch (error) {
      console.error('[palette] No se pudieron cargar los colores personalizados', error);
      this.customColors.set([]);
    }
    if (base.length > 0) {
      this.selectedColor.set(base[0]);
    }
  }

  select(color: HexColor): void {
    this.selectedColor.set(normalizeHex(color));
  }

  isCustom(color: HexColor): boolean {
    const normalized = normalizeHex(color);
    return !this.baseColors().includes(normalized) && this.customColors().includes(normalized);
  }

  /** Añade un color (y lo selecciona). Si ya existe en la paleta, solo lo selecciona. */
  async addColor(color: string): Promise<HexColor> {
    const normalized = normalizeHex(color);
    if (!this.colors().includes(normalized)) {
      await this.repository.addCustomColor(normalized);
      this.customColors.update((list) => [...list, normalized]);
    }
    this.selectedColor.set(normalized);
    return normalized;
  }
}
