import { addIcons } from 'ionicons';
import { carSport, colorPalette, cube, happy, image, leaf, paw, sparkles } from 'ionicons/icons';
import { CategoryId } from '../../domain/models/artwork.model';

/** Aspecto de una categoría: es presentación, por eso vive aquí y no en catalog.json. */
export interface CategoryVisual {
  readonly icon: string;
  /** Color de acento de la categoría. */
  readonly color: string;
}

const VISUALS: Readonly<Record<string, CategoryVisual>> = {
  animales: { icon: 'paw', color: '#f08c4a' },
  personajes: { icon: 'happy', color: '#e2668d' },
  naturaleza: { icon: 'leaf', color: '#4caf78' },
  fantasia: { icon: 'sparkles', color: '#8b6cf0' },
  vehiculos: { icon: 'car-sport', color: '#3d8bfd' },
  objetos: { icon: 'cube', color: '#d9a21b' },
  paisajes: { icon: 'image', color: '#22aab0' },
};

const FALLBACK: CategoryVisual = { icon: 'color-palette', color: '#6c5ce7' };

let registered = false;

/** Registra los iconos de las categorías (una sola vez). */
export function registerCategoryIcons(): void {
  if (!registered) {
    addIcons({ paw, happy, leaf, sparkles, carSport, cube, image, colorPalette });
    registered = true;
  }
}

export function categoryVisual(id: CategoryId | null | undefined): CategoryVisual {
  return (id && VISUALS[id]) || FALLBACK;
}
