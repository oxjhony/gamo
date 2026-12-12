import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { LibraryService } from '../../core/library/library.service';
import { ArtworkCardComponent } from '../../shared/ui/artwork-card/artwork-card.component';
import { categoryVisual, registerCategoryIcons } from '../../shared/ui/category-visuals';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';

/** Ilustraciones de una categoría, con su progreso. */
@Component({
  selector: 'app-category-detail',
  imports: [
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonIcon,
    IonSpinner,
    IonButton,
    ArtworkCardComponent,
    EmptyStateComponent,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar class="page-toolbar">
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/categories" text="" [attr.aria-label]="t().categories.backLabel"></ion-back-button>
        </ion-buttons>
        <ion-title>{{ title() }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="app-page">
      @switch (library.status()) {
        @case ('error') {
          <app-empty-state icon="alert-circle-outline" [alert]="true" [heading]="t().common.catalogError" [message]="t().common.tryAgain">
            <ion-button shape="round" (click)="refresh()">{{ t().common.retry }}</ion-button>
          </app-empty-state>
        }
        @case ('ready') {
          @if (category(); as c) {
            <div class="banner" [style.--accent]="visual().color">
              <span class="icon"><ion-icon [name]="visual().icon" aria-hidden="true"></ion-icon></span>
              <div>
                <p class="description">{{ i18n.content(c.description ?? '') }}</p>
                <p class="count">{{ t().common.drawings(entries().length) }}</p>
              </div>
            </div>
            @if (entries().length > 0) {
              <div class="grid" [attr.data-testid]="'category-artworks-' + c.id">
                @for (entry of entries(); track entry.artwork.id; let i = $index) {
                  <app-artwork-card class="app-enter" [style.--i]="i" [entry]="entry" />
                }
              </div>
            } @else {
              <app-empty-state icon="brush-outline" [heading]="t().common.comingSoon" [message]="t().categories.empty" />
            }
          } @else {
            <app-empty-state icon="alert-circle-outline" [heading]="t().categories.notFound" />
          }
        }
        @default {
          <div class="loading"><ion-spinner name="crescent" [attr.aria-label]="t().common.loading"></ion-spinner></div>
        }
      }
    </ion-content>
  `,
  styles: `
    .banner {
      --accent: #1f4e9e;
      display: flex;
      align-items: center;
      gap: 14px;
      margin: 4px var(--app-gutter) 16px;
      padding: 14px 16px;
      border-radius: var(--app-radius-lg);
      background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 22%, var(--app-surface)), var(--app-surface));
      box-shadow: var(--app-shadow-sm);
    }
    .icon {
      display: grid;
      place-items: center;
      flex: 0 0 48px;
      height: 48px;
      border-radius: 16px;
      background: var(--accent);
      color: #fff;
      font-size: 24px;
    }
    .description { margin: 0; font-size: 14px; color: var(--app-text); }
    .count { margin: 4px 0 0; font-size: 12px; font-weight: 700; color: var(--accent); }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 12px;
      padding: 0 var(--app-gutter) 24px;
    }
    .loading { display: grid; place-items: center; min-height: 60vh; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryDetailPage implements ViewWillEnter {
  /** Parámetro de ruta :categoryId. */
  readonly categoryId = input.required<string>();

  protected readonly library = inject(LibraryService);
  protected readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  protected readonly category = computed(() => this.library.categories().find((c) => c.id === this.categoryId()) ?? null);
  protected readonly title = computed(() => {
    const category = this.category();
    return category ? this.i18n.content(category.title) : this.t().categories.fallbackTitle;
  });
  protected readonly entries = computed(() =>
    this.library.entries().filter((e) => e.artwork.categoryId === this.categoryId()),
  );
  protected readonly visual = computed(() => categoryVisual(this.categoryId()));

  constructor() {
    registerCategoryIcons();
  }

  ionViewWillEnter(): void {
    this.refresh();
  }

  refresh(): void {
    void this.library.refresh();
  }
}
