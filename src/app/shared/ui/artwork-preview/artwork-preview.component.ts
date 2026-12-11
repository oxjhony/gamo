import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ArtworkService } from '../../../core/artwork/artwork.service';
import { ArtworkId, LoadedArtwork, RegionId } from '../../../domain/models/artwork.model';
import { SvgRenderer } from '../../../features/editor/rendering/svg-renderer';

const NO_HIGHLIGHT: ReadonlySet<RegionId> = new Set();

/**
 * Miniatura de una ilustración con su progreso real: las regiones completadas se ven con su color
 * (o, en ilustraciones con foto, con la foto revelada). Sin progreso, muestra la miniatura del catálogo.
 * Usa el mismo SvgRenderer que el editor, en modo `preview` (sin números ni interacción).
 */
@Component({
  selector: 'app-artwork-preview',
  template: `
    @if (!showSvg()) {
      <img [src]="fallbackUrl()" alt="" loading="lazy" decoding="async" draggable="false" />
    }
    <div #host class="ap-host" [class.is-hidden]="!showSvg()"></div>
  `,
  styles: `
    app-artwork-preview { position: relative; display: block; width: 100%; height: 100%; }
    app-artwork-preview > img,
    app-artwork-preview > .ap-host { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
    app-artwork-preview > .ap-host.is-hidden { display: none; }
    app-artwork-preview .artwork-preview-svg { display: block; width: 100%; height: 100%; }
    app-artwork-preview .artwork-preview-svg.is-photo .photo-base { filter: grayscale(1) brightness(1.15) contrast(0.65); }
    app-artwork-preview .artwork-preview-svg.is-photo .region { fill-opacity: 0; }
    app-artwork-preview .artwork-preview-svg.is-photo .region.is-completed { stroke-opacity: 0; }
  `,
  // Sin encapsulación: el SVG se inserta por código y no lleva los atributos de Angular.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArtworkPreviewComponent {
  readonly artworkId = input.required<ArtworkId>();
  readonly completedRegions = input<readonly RegionId[]>([]);
  readonly fallbackUrl = input.required<string>();

  private readonly artworks = inject(ArtworkService);
  private readonly hostRef = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private readonly renderer = new SvgRenderer();
  private readonly loaded = signal<LoadedArtwork | null>(null);
  private mounted: LoadedArtwork | null = null;

  protected readonly showSvg = computed(
    () => this.completedRegions().length > 0 && this.loaded()?.definition.id === this.artworkId(),
  );

  constructor() {
    // Solo se carga la ilustración (cacheada por ArtworkService) si hay algo que colorear.
    effect(() => {
      const id = this.artworkId();
      if (this.completedRegions().length === 0 || this.loaded()?.definition.id === id) {
        return;
      }
      this.artworks.load(id).then(
        (artwork) => {
          if (this.artworkId() === id) {
            this.loaded.set(artwork);
          }
        },
        (error: unknown) => console.warn('[preview] No se pudo cargar la ilustración', id, error),
      );
    });

    afterRenderEffect(() => {
      const artwork = this.loaded();
      const completed = this.completedRegions();
      if (!artwork || !this.showSvg()) {
        return;
      }
      if (artwork !== this.mounted) {
        this.renderer.mount(this.hostRef().nativeElement, artwork, { mode: 'preview' });
        this.mounted = artwork;
      }
      this.renderer.sync(new Set(completed), NO_HIGHLIGHT);
    });

    inject(DestroyRef).onDestroy(() => this.renderer.unmount());
  }
}
