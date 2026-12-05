import { ChangeDetectionStrategy, Component, OnDestroy, effect, inject, input, viewChild } from '@angular/core';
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
import { RegionId } from '../../../domain/models/artwork.model';
import { ColoringCanvasComponent } from '../components/coloring-canvas/coloring-canvas.component';
import { EditorToolbarComponent } from '../components/editor-toolbar/editor-toolbar.component';
import { PaletteBarComponent } from '../components/palette-bar/palette-bar.component';
import { ColoringSessionService } from '../services/coloring-session.service';
import { HistoryService } from '../services/history.service';
import { PaletteService } from '../services/palette.service';
import { RegionSelectionService } from '../services/region-selection.service';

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
  private readonly alerts = inject(AlertController);
  private readonly canvas = viewChild(ColoringCanvasComponent);

  constructor() {
    effect(() => {
      void this.session.open(this.artworkId());
    });
  }

  onRegionTap(regionId: RegionId): void {
    this.session.fillRegion(regionId);
  }

  async onColorAdd(color: string): Promise<void> {
    try {
      await this.palette.addColor(color);
    } catch (error) {
      console.error('[editor] No se pudo añadir el color', error);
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

  zoomIn(): void {
    this.canvas()?.zoomBy(1.5);
  }

  zoomOut(): void {
    this.canvas()?.zoomBy(1 / 1.5);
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
    void this.session.flush();
  }
}
