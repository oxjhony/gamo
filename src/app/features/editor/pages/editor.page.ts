import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import {
  AlertController,
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ViewWillLeave,
} from '@ionic/angular';
import { ColoringPersistenceService } from '../../../core/persistence/coloring-persistence.service';
import { HapticsService } from '../../../core/platform/haptics.service';
import { contrastingInk } from '../../../domain/color/color';
import { ColorId, ColoringColor, HexColor, RegionId } from '../../../domain/models/artwork.model';
import { ColoringCanvasComponent } from '../components/coloring-canvas/coloring-canvas.component';
import { EditorToolbarComponent } from '../components/editor-toolbar/editor-toolbar.component';
import { PaletteAttention, PaletteBarComponent } from '../components/palette-bar/palette-bar.component';
import { ColoringSessionService } from '../services/coloring-session.service';
import { HistoryService } from '../services/history.service';
import { PaletteService } from '../services/palette.service';
import { RegionSelectionService } from '../services/region-selection.service';

/** Indicación breve tras tocar una región con un número/color que no le corresponde. */
interface RegionHint {
  readonly regionName: string;
  readonly required: ColoringColor;
}

const HINT_DURATION_MS = 3000;

/** Pantalla del editor. Contenedor delgado: compone los componentes y delega en la sesión. */
@Component({
  selector: 'app-editor',
  imports: [
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonSpinner,
    ColoringCanvasComponent,
    PaletteBarComponent,
    EditorToolbarComponent,
  ],
  providers: [ColoringSessionService, HistoryService, PaletteService, RegionSelectionService],
  templateUrl: './editor.page.html',
  styleUrl: './editor.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditorPage implements ViewWillLeave, OnDestroy {
  /** Parámetro de ruta :artworkId (withComponentInputBinding). */
  readonly artworkId = input.required<string>();

  protected readonly session = inject(ColoringSessionService);
  protected readonly palette = inject(PaletteService);
  protected readonly persistence = inject(ColoringPersistenceService);
  private readonly haptics = inject(HapticsService);
  private readonly alerts = inject(AlertController);
  private readonly canvas = viewChild(ColoringCanvasComponent);

  protected readonly hint = signal<RegionHint | null>(null);
  protected readonly attention = signal<PaletteAttention | null>(null);
  protected readonly progressPercent = computed(() => Math.round(this.session.progress() * 100));
  private hintTimer: ReturnType<typeof setTimeout> | null = null;
  private attentionNonce = 0;

  constructor() {
    effect(() => {
      void this.session.open(this.artworkId());
    });
  }

  onRegionTap(regionId: RegionId): void {
    const outcome = this.session.tapRegion(regionId);
    switch (outcome.kind) {
      case 'filled':
        this.clearHint();
        this.haptics.success();
        break;
      case 'wrong-color':
        // La región no cambia: aviso discreto e indicación del número que necesita.
        this.canvas()?.flashError(regionId);
        this.haptics.warning();
        this.showHint(regionId, outcome.required);
        break;
      case 'already-completed':
      case 'erased':
      case 'ignored':
        break;
    }
  }

  onColorSelect(colorId: ColorId): void {
    this.session.selectColor(colorId);
    this.clearHint();
  }

  inkFor(color: HexColor): HexColor {
    return contrastingInk(color);
  }

  /** Selecciona el número que necesita la última región tocada. */
  useHintColor(): void {
    const hint = this.hint();
    if (hint) {
      this.onColorSelect(hint.required.id);
    }
  }

  async confirmReset(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Restablecer ilustración',
      message: 'Se borrarán todos los colores. Podrás deshacerlo mientras sigas en esta pantalla.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Restablecer', role: 'destructive', handler: () => void this.session.reset() },
      ],
    });
    await alert.present();
  }

  toggleErase(): void {
    this.session.setTool(this.session.tool() === 'erase' ? 'fill' : 'erase');
    this.clearHint();
  }

  fit(): void {
    this.canvas()?.resetView();
  }

  retry(): void {
    void this.session.open(this.artworkId());
  }

  ionViewWillLeave(): void {
    void this.session.flush();
  }

  ngOnDestroy(): void {
    this.clearHint();
    void this.session.flush();
  }

  private showHint(regionId: RegionId, required: ColoringColor): void {
    const region = this.session.regions().find((r) => r.id === regionId);
    this.hint.set({ regionName: region?.name ?? regionId, required });
    this.attention.set({ colorId: required.id, nonce: ++this.attentionNonce });
    if (this.hintTimer) {
      clearTimeout(this.hintTimer);
    }
    this.hintTimer = setTimeout(() => this.hint.set(null), HINT_DURATION_MS);
  }

  private clearHint(): void {
    if (this.hintTimer) {
      clearTimeout(this.hintTimer);
      this.hintTimer = null;
    }
    this.hint.set(null);
  }
}
