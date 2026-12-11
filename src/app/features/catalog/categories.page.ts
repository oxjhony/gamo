import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar, ViewWillEnter } from '@ionic/angular';
import { LibraryService } from '../../core/library/library.service';
import { categoryVisual, registerCategoryIcons } from '../../shared/ui/category-visuals';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';

/** Categorías del catálogo con el número real de ilustraciones y el avance del usuario en cada una. */
@Component({
  selector: 'app-categories',
  imports: [RouterLink, IonHeader, IonToolbar, IonTitle, IonContent, IonIcon, IonSpinner, IonButton, EmptyStateComponent],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar class="page-toolbar"><ion-title>Categorías</ion-title></ion-toolbar>
    </ion-header>
    <ion-content class="app-page">
      @switch (library.status()) {
        @case ('error') {
          <app-empty-state icon="alert-circle-outline" [alert]="true" heading="No se pudo cargar el catálogo" [message]="library.error() ?? ''">
            <ion-button shape="round" (click)="refresh()">Reintentar</ion-button>
          </app-empty-state>
        }
        @case ('ready') {
          <p class="intro">Elige un tema y empieza a colorear.</p>
          <div class="grid" data-testid="categories">
            @for (s of library.categorySummaries(); track s.category.id; let i = $index) {
              @let v = visual(s.category.id);
              <a
                class="tile app-enter"
                [style.--i]="i"
                [style.--accent]="v.color"
                [class.is-empty]="s.artworkCount === 0"
                [routerLink]="['/categories', s.category.id]"
                [attr.data-testid]="'category-' + s.category.id"
              >
                <span class="icon"><ion-icon [name]="v.icon" aria-hidden="true"></ion-icon></span>
                <span class="title">{{ s.category.title }}</span>
                @if (s.category.description) {
                  <span class="description">{{ s.category.description }}</span>
                }
                <span class="footer">
                  @if (s.artworkCount === 0) {
                    <span class="count">Próximamente</span>
                  } @else {
                    <span class="count">{{ s.artworkCount }} {{ s.artworkCount === 1 ? 'dibujo' : 'dibujos' }}</span>
                    @if (s.progress > 0) {
                      <span class="done">{{ s.completedCount }}/{{ s.artworkCount }} ✓</span>
                    }
                  }
                </span>
                @if (s.artworkCount > 0) {
                  <span class="bar" aria-hidden="true"><span class="fill" [style.width.%]="s.progress * 100"></span></span>
                }
              </a>
            }
          </div>
        }
        @default {
          <div class="loading"><ion-spinner name="crescent" aria-label="Cargando"></ion-spinner></div>
        }
      }
    </ion-content>
  `,
  styles: `
    .intro { margin: 4px var(--app-gutter) 14px; color: var(--app-text-muted); font-size: 14px; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
      gap: 12px;
      padding: 0 var(--app-gutter) 24px;
    }
    .tile {
      --accent: #6c5ce7;
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-height: 168px;
      padding: 14px;
      border-radius: var(--app-radius-lg);
      background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 20%, var(--app-surface)), var(--app-surface) 70%);
      box-shadow: var(--app-shadow-sm);
      color: var(--app-text);
      text-decoration: none;
      overflow: hidden;
      transition: transform 160ms ease;
    }
    .tile:active { transform: scale(0.97); }
    .tile:focus-visible { outline: 3px solid var(--ion-color-primary); outline-offset: 2px; }
    .tile.is-empty { opacity: 0.72; }
    .icon {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      margin-bottom: 6px;
      border-radius: 14px;
      background: var(--accent);
      color: #fff;
      font-size: 22px;
      box-shadow: 0 6px 14px color-mix(in srgb, var(--accent) 40%, transparent);
    }
    .title { font-size: 16px; font-weight: 800; }
    .description { font-size: 12px; line-height: 1.35; color: var(--app-text-muted); }
    .footer { display: flex; justify-content: space-between; align-items: center; margin-top: auto; padding-top: 8px; font-size: 12px; font-weight: 700; }
    .count { color: var(--accent); }
    .done { color: var(--app-text-muted); }
    .bar { display: block; height: 4px; margin-top: 6px; border-radius: 999px; background: var(--app-track); overflow: hidden; }
    .fill { display: block; height: 100%; background: var(--accent); border-radius: inherit; transition: width 500ms ease; }
    .loading { display: grid; place-items: center; min-height: 60vh; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoriesPage implements ViewWillEnter {
  protected readonly library = inject(LibraryService);
  protected readonly visual = categoryVisual;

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
