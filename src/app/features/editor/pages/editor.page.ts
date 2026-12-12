import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ToastController,
  ViewWillLeave,
} from '@ionic/angular';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ColoringPersistenceService } from '../../../core/persistence/coloring-persistence.service';
import { HapticsService } from '../../../core/platform/haptics.service';
import { contrastingInk } from '../../../domain/color/color';
import { ColorProgress } from '../../../domain/coloring-engine/coloring-engine';
import { ColorId, ColoringColor, HexColor, RegionId } from '../../../domain/models/artwork.model';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { ProgressRingComponent } from '../../../shared/ui/progress-ring/progress-ring.component';
import { ColoringCanvasComponent } from '../components/coloring-canvas/coloring-canvas.component';
import { EditorToolbarComponent } from '../components/editor-toolbar/editor-toolbar.component';
import { PaletteAttention, PaletteBarComponent } from '../components/palette-bar/palette-bar.component';
import { SelectedColorComponent } from '../components/selected-color/selected-color.component';
import { ZoomControlsComponent } from '../components/zoom-controls/zoom-controls.component';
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
    IonButton,
    ColoringCanvasComponent,
    PaletteBarComponent,
    EditorToolbarComponent,
    ZoomControlsComponent,
    SelectedColorComponent,
    ProgressRingComponent,
    EmptyStateComponent,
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
  protected readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  protected readonly palette = inject(PaletteService);
  protected readonly persistence = inject(ColoringPersistenceService);
  private readonly haptics = inject(HapticsService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  protected readonly canvas = viewChild(ColoringCanvasComponent);

  /** Factor de cada pulsación de los botones de zoom. */
  protected readonly zoomStep = 1.5;
  protected readonly hint = signal<RegionHint | null>(null);
  protected readonly attention = signal<PaletteAttention | null>(null);
  protected readonly saving = signal(false);
  protected readonly progressPercent = computed(() => Math.round(this.session.progress() * 100));
  protected readonly title = computed(() => {
    const artwork = this.session.artwork();
    return artwork ? this.i18n.content(artwork.definition.title) : this.t().editor.loadingTitle;
  });
  protected readonly canvasScale = computed(() => this.canvas()?.scale() ?? 1);
  /** Avance del número seleccionado: cuántas regiones le quedan. */
  protected readonly selectedProgress = computed<ColorProgress | null>(() => {
    const id = this.palette.selectedColorId();
    return this.session.colorProgress().find((p) => p.color.id === id) ?? null;
  });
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
    const t = this.t().editor;
    const alert = await this.alerts.create({
      header: t.resetTitle,
      message: t.resetMessage,
      buttons: [
        { text: t.cancel, role: 'cancel' },
        { text: t.resetConfirm, role: 'destructive', handler: () => void this.session.reset() },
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

  zoom(factor: number): void {
    this.canvas()?.zoomBy(factor);
  }

  /** Guardado explícito, con confirmación breve. El guardado automático sigue activo. */
  async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    let message = this.t().editor.saved;
    let color = 'success';
    try {
      await this.session.saveNow();
    } catch (error) {
      console.error('[editor] No se pudo guardar', error);
      message = this.t().editor.saveError;
      color = 'danger';
    } finally {
      this.saving.set(false);
    }
    const toast = await this.toasts.create({ message, color, duration: 1800, position: 'top', cssClass: 'app-toast' });
    await toast.present();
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
