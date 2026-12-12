import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { LibraryService } from '../../core/library/library.service';
import { ArtworkCardComponent } from '../../shared/ui/artwork-card/artwork-card.component';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';

type GalleryTab = 'pending' | 'completed';

/** Galería: dibujos pendientes y terminados, con su porcentaje y la fecha de la última edición. */
@Component({
  selector: 'app-gallery',
  imports: [
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonSpinner,
    IonButton,
    ArtworkCardComponent,
    EmptyStateComponent,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar class="page-toolbar"><ion-title>{{ t().gallery.title }}</ion-title></ion-toolbar>
      <ion-toolbar class="page-toolbar segment-toolbar">
        <ion-segment [value]="tab()" (ionChange)="onTab($event.detail.value)" data-testid="gallery-segment">
          <ion-segment-button value="pending" data-testid="gallery-tab-pending">
            <ion-label>{{ t().gallery.pending(library.gallery().pending.length) }}</ion-label>
          </ion-segment-button>
          <ion-segment-button value="completed" data-testid="gallery-tab-completed">
            <ion-label>{{ t().gallery.completed(library.gallery().completed.length) }}</ion-label>
          </ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </ion-header>
    <ion-content class="app-page">
      @switch (library.status()) {
        @case ('error') {
          <app-empty-state icon="alert-circle-outline" [alert]="true" [heading]="t().gallery.loadError" [message]="t().common.tryAgain">
            <ion-button shape="round" (click)="refresh()">{{ t().common.retry }}</ion-button>
          </app-empty-state>
        }
        @case ('ready') {
          @if (library.progressError()) {
            <p class="warning" role="alert">{{ t().gallery.progressError }}</p>
          }
          @if (visible().length > 0) {
            <div class="list" [attr.data-testid]="'gallery-' + tab()">
              @for (entry of visible(); track entry.artwork.id; let i = $index) {
                <app-artwork-card class="app-enter" [style.--i]="i" [entry]="entry" variant="row" [showDate]="true" />
              }
            </div>
          } @else if (tab() === 'pending') {
            <app-empty-state icon="brush-outline" [heading]="t().gallery.pendingEmpty" [message]="t().gallery.pendingEmptyMessage">
              <ion-button shape="round" routerLink="/categories">{{ t().gallery.explore }}</ion-button>
            </app-empty-state>
          } @else {
            <app-empty-state icon="images-outline" [heading]="t().gallery.completedEmpty" [message]="t().gallery.completedEmptyMessage" />
          }
        }
        @default {
          <div class="loading"><ion-spinner name="crescent" [attr.aria-label]="t().common.loading"></ion-spinner></div>
        }
      }
    </ion-content>
  `,
  styles: `
    .segment-toolbar { --min-height: 48px; --padding-start: var(--app-gutter); --padding-end: var(--app-gutter); }
    .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; padding: 12px var(--app-gutter) 24px; }
    .warning { margin: 12px var(--app-gutter) 0; padding: 10px 14px; border-radius: var(--app-radius-md); background: var(--app-danger-soft); color: var(--ion-color-danger); font-size: 13px; }
    .loading { display: grid; place-items: center; min-height: 60vh; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GalleryPage implements ViewWillEnter {
  protected readonly library = inject(LibraryService);
  protected readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  protected readonly tab = signal<GalleryTab>('pending');
  protected readonly visible = computed(() => {
    const g = this.library.gallery();
    return this.tab() === 'completed' ? g.completed : g.pending;
  });

  ionViewWillEnter(): void {
    this.refresh();
  }

  refresh(): void {
    void this.library.refresh();
  }

  onTab(value: unknown): void {
    if (value === 'pending' || value === 'completed') {
      this.tab.set(value);
    }
  }
}
