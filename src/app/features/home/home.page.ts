import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonCard,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { ArtworkService } from '../../core/artwork/artwork.service';
import { ColoringPersistenceService } from '../../core/persistence/coloring-persistence.service';
import { ArtworkSummary } from '../../domain/models/artwork.model';

interface HomeItem extends ArtworkSummary {
  readonly colored: number;
  readonly total: number | null;
}

/** Pantalla principal mínima (Fase 2): lista de ilustraciones con su progreso. */
@Component({
  selector: 'app-home',
  imports: [RouterLink, IonHeader, IonToolbar, IonTitle, IonContent, IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle],
  template: `
    <ion-header>
      <ion-toolbar><ion-title>gamiColor</ion-title></ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
      <div class="grid">
        @for (item of items(); track item.id) {
          <ion-card button [routerLink]="['/editor', item.id]" [attr.data-testid]="'artwork-' + item.id">
            <img [src]="item.thumbnailUrl" [alt]="item.title" />
            <ion-card-header>
              <ion-card-title>{{ item.title }}</ion-card-title>
              <ion-card-subtitle data-testid="artwork-progress">
                @if (item.total) {
                  {{ item.colored }}/{{ item.total }} regiones
                } @else {
                  Sin empezar
                }
              </ion-card-subtitle>
            </ion-card-header>
          </ion-card>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; }
    ion-card { margin: 0; }
    img { display: block; width: 100%; aspect-ratio: 1; object-fit: contain; background: #fff; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements ViewWillEnter {
  private readonly artworks = inject(ArtworkService);
  private readonly persistence = inject(ColoringPersistenceService);

  readonly items = signal<readonly HomeItem[]>([]);
  readonly error = signal<string | null>(null);

  ionViewWillEnter(): void {
    void this.refresh();
  }

  private async refresh(): Promise<void> {
    let list: ArtworkSummary[];
    try {
      list = await this.artworks.listArtworks();
      this.error.set(null);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
      return;
    }
    // El catálogo se muestra aunque el progreso no esté disponible todavía.
    if (this.items().length === 0) {
      this.items.set(list.map((a) => ({ ...a, colored: 0, total: null })));
    }
    try {
      // Espera a que se escriba lo pendiente para mostrar el progreso real.
      await this.persistence.flush();
      const saved = await this.persistence.listAll();
      const byId = new Map(saved.map((p) => [p.artworkId, p]));
      this.items.set(
        list.map((a) => ({
          ...a,
          colored: byId.get(a.id)?.completedCount ?? 0,
          total: byId.get(a.id)?.totalRegions ?? null,
        })),
      );
    } catch (e) {
      console.error('[home] No se pudo leer el progreso', e);
    }
  }
}
