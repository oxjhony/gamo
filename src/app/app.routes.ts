import { Routes } from '@angular/router';

export const routes: Routes = [
  // El editor va fuera de las pestañas: el lienzo ocupa toda la pantalla.
  {
    path: 'editor/:artworkId',
    loadComponent: () => import('./features/editor/pages/editor.page').then((m) => m.EditorPage),
  },
  {
    path: '',
    loadComponent: () => import('./features/shell/tabs.page').then((m) => m.TabsPage),
    children: [
      {
        path: 'home',
        loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
      },
      {
        path: 'categories',
        loadComponent: () => import('./features/catalog/categories.page').then((m) => m.CategoriesPage),
      },
      {
        path: 'categories/:categoryId',
        loadComponent: () => import('./features/catalog/category-detail.page').then((m) => m.CategoryDetailPage),
      },
      {
        path: 'gallery',
        loadComponent: () => import('./features/gallery/gallery.page').then((m) => m.GalleryPage),
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
      },
      { path: '', redirectTo: 'home', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: 'home' },
];
